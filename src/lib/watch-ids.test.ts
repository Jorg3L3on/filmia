import "@/lib/test-support/node-async-local-storage";

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external.js";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external.js";
import { executeRevalidates } from "next/dist/server/revalidation-utils.js";
import { memoryIncrementalCache } from "@/lib/test-support/incremental-cache";
import { titleWatchIds } from "@/lib/watch-ids";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const answer = (rows: [string, string][]) => async () =>
  Response.json({
    results: {
      bindings: rows.map(([p, v]) => ({ p: { value: `http://www.wikidata.org/prop/direct/${p}` }, v: { value: v } })),
    },
  });
const netflix = answer([["P1874", "80100172"]]);
const timeout = async () => {
  throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
};

// The failures live in the process: every test asks for its own titles.
let nextId = 1000;
const newTitle = () => nextId++;

describe("titleWatchIds: a Wikidata failure is not a week without ids (FIL-123)", () => {
  let incrementalCache = memoryIncrementalCache();
  let wikidata = mock.method(globalThis, "fetch", netflix as typeof fetch);
  /** Next dates its entries with `performance`, the failures use `Date`: both move together. */
  const pass = (ms: number) => {
    mock.timers.tick(ms);
    const { now } = performance;
    mock.method(performance, "now", () => now.call(performance) + ms);
  };
  const wikidataIs = (next: () => Promise<Response>) => wikidata.mock.mockImplementation(next as typeof fetch);
  const calls = () => wikidata.mock.callCount();

  /** One page of the app asking for these titles. */
  const visit = async (...ids: number[]) => {
    const workStore = { page: "/perfil/page", route: "/perfil", incrementalCache };
    const request = { type: "request", phase: "render", url: { pathname: "/perfil", search: "" } };
    const result = await workAsyncStorage.run(workStore as never, () =>
      workUnitAsyncStorage.run(request as never, () => Promise.all(ids.map((id) => titleWatchIds("MOVIE", id)))),
    );
    await executeRevalidates(workStore as never);
    return result;
  };

  beforeEach(() => {
    incrementalCache = memoryIncrementalCache();
    wikidata = mock.method(globalThis, "fetch", netflix as typeof fetch);
    mock.timers.enable({ apis: ["Date"], now: Date.now() });
  });

  afterEach(() => {
    mock.timers.reset();
    mock.restoreAll();
    delete (globalThis as { __incrementalCache?: unknown }).__incrementalCache;
  });

  for (const [name, failure] of [
    ["timeout", timeout],
    ["429", async () => new Response("slow down", { status: 429 })],
    ["broken answer", async () => new Response("<html>", { status: 200 })],
  ] as const) {
    it(`${name}: no ids for ten minutes, then the real ones`, async () => {
      const id = newTitle();
      wikidataIs(failure);
      assert.deepEqual(await visit(id), [{}]);
      wikidataIs(netflix);
      pass(9 * MINUTE);
      assert.deepEqual(await visit(id), [{}]);
      assert.equal(calls(), 1, "still inside the short wait");
      pass(2 * MINUTE);
      assert.deepEqual(await visit(id), [{ NETFLIX: "80100172" }]);
      await visit(id);
      assert.equal(calls(), 2, "the good answer is cached");
    });
  }

  it("a title Wikidata has no ids for stays cached for the week", async () => {
    const id = newTitle();
    wikidataIs(answer([]));
    assert.deepEqual(await visit(id), [{}]);
    pass(6 * DAY);
    assert.deepEqual(await visit(id), [{}]);
    assert.equal(calls(), 1);
    pass(2 * DAY);
    await visit(id);
    assert.equal(calls(), 2, "asked again after the week");
  });

  it("in an outage, a list of many titles waits for Wikidata once", async () => {
    const list = Array.from({ length: 120 }, newTitle);
    wikidataIs(timeout);
    await visit(...list);
    assert.equal(calls(), 120);
    assert.deepEqual(await visit(...list), list.map(() => ({})));
    assert.equal(calls(), 120, "the second visit does not ask again");
  });

  it("remembers a bounded number of failures, dropping the oldest", async () => {
    const list = Array.from({ length: 501 }, newTitle);
    wikidataIs(timeout);
    await visit(...list);
    await visit(...list.slice(1));
    assert.equal(calls(), 501);
    await visit(list[0]);
    assert.equal(calls(), 502);
  });

  it("ids already stored survive an outage after their week", async () => {
    const id = newTitle();
    await visit(id);
    const log = mock.method(console, "error", () => {});
    wikidataIs(timeout);
    pass(8 * DAY);
    assert.deepEqual(await visit(id), [{ NETFLIX: "80100172" }]);
    assert.deepEqual(await visit(id), [{ NETFLIX: "80100172" }]);
    assert.equal(calls(), 2, "one new try, not one per visit");
    assert.ok(log.mock.callCount() > 0, "Next logs the failed refresh");
  });

  it("outside a request: same answers with a cache, same rejection without one", async () => {
    const id = newTitle();
    await assert.rejects(titleWatchIds("MOVIE", id), /incrementalCache missing/);
    (globalThis as { __incrementalCache?: unknown }).__incrementalCache = incrementalCache;
    assert.deepEqual(await titleWatchIds("MOVIE", id), { NETFLIX: "80100172" });
    assert.deepEqual(await titleWatchIds("MOVIE", id), { NETFLIX: "80100172" });
    assert.equal(calls(), 1);
    wikidataIs(timeout);
    assert.deepEqual(await titleWatchIds("MOVIE", newTitle()), {});
  });
});
