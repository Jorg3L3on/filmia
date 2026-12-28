import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bodySize, hasSavesInFlight, KEEPALIVE_BUDGET, keepSavesAlive, PageLeftError, sendWaitingSaves, watchPageLeaving } from "@/lib/saves-in-flight";

type Call = { init: RequestInit | undefined; answer: () => void; fail: () => void };

/** A network where each request waits until the test answers it. */
const network = () => {
  const calls: Call[] = [];
  const send = keepSavesAlive(
    (_input, init) =>
      new Promise((resolve, reject) => {
        calls.push({ init, answer: () => resolve(new Response("ok")), fail: () => reject(new TypeError("Failed to fetch")) });
      }),
  );
  return { calls, send };
};

const save = (body: BodyInit): RequestInit => ({ method: "POST", headers: { "next-action": "abc" }, body });

describe("a save outlives the page that sent it (FIL-134)", () => {
  it("asks the browser to finish a save, and leaves everything else as it was", async () => {
    const { calls, send } = network();
    const saved = save('["t1"]');
    const sent = [send("/titulos/t1", saved), send("/listas?_rsc=x", { headers: { rsc: "1" } }), send("/api/poster")];
    assert.equal(calls[0].init?.keepalive, true);
    assert.equal(calls[0].init?.body, '["t1"]');
    assert.equal(saved.keepalive, undefined);
    assert.equal(calls[1].init?.keepalive, undefined);
    assert.equal(calls[2].init, undefined);
    for (const call of calls) call.answer();
    await Promise.all(sent);
  });

  it("knows a save is in flight until it is answered or fails", async () => {
    const { calls, send } = network();
    assert.equal(hasSavesInFlight(), false);
    const reading = send("/listas?_rsc=x", { headers: { rsc: "1" } });
    assert.equal(hasSavesInFlight(), false);
    const first = send("/", save("[1]"));
    const second = send("/", save("[2]"));
    calls[1].answer();
    await first;
    assert.equal(hasSavesInFlight(), true);
    calls[2].fail();
    await assert.rejects(second, /Failed to fetch/);
    assert.equal(hasSavesInFlight(), false);
    calls[0].answer();
    await reading;
  });

  it("never goes over the budget, and gets it back when saves are answered", async () => {
    const { calls, send } = network();
    const half = "x".repeat(KEEPALIVE_BUDGET / 2);
    const sent = [send("/", save(half)), send("/", save(half)), send("/", save("[3]"))];
    assert.deepEqual(calls.map((call) => call.init?.keepalive), [true, true, undefined]);
    calls[0].answer();
    await sent[0];
    sent.push(send("/", save("[4]")));
    assert.equal(calls[3].init?.keepalive, true);
    for (const call of calls) call.answer();
    await Promise.all(sent);
  });

  it("measures text and forms, and sends files the way it did before", async () => {
    assert.equal(bodySize("año"), 4);
    assert.equal(bodySize(null), 0);
    const form = new FormData();
    form.set("review", "Buenísima");
    assert.ok((bodySize(form) ?? 0) > "Buenísima".length);
    form.set("photo", new Blob(["x"]), "a.png");
    assert.equal(bodySize(form), null);
    const { calls, send } = network();
    const sent = send("/", save(form));
    assert.equal(calls[0].init?.keepalive, undefined);
    assert.equal(hasSavesInFlight(), true);
    calls[0].answer();
    await sent;
  });
});

/** Next's queue: each save is sent when the one before it is answered or fails. */
const oneAtATime = (send: typeof fetch) => {
  let last: Promise<unknown> = Promise.resolve();
  return (body: string) => {
    const mine = last.then(() => send("/", save(body)));
    last = mine.catch(() => undefined);
    return mine;
  };
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("a save that waits its turn leaves with the page (FIL-135)", () => {
  it("sends every waiting save, in order and before the page is gone", async () => {
    const { calls, send } = network();
    const queue = oneAtATime(send);
    const results = ["[1]", "[2]", "[3]"].map((body) => queue(body).catch((error: unknown) => error));
    await tick();
    assert.equal(calls.length, 1);

    const { sentEarly, done } = sendWaitingSaves();
    // Only microtasks: a page that is leaving gets no more timers.
    for (let i = 0; i < 50; i++) await Promise.resolve();
    assert.equal(sentEarly, true);
    assert.deepEqual(calls.map((call) => call.init?.body), ["[1]", "[2]", "[3]"]);
    assert.ok(calls.every((call) => call.init?.keepalive));
    done();
    for (const result of await Promise.all(results)) assert.ok(result instanceof PageLeftError);
    assert.equal(hasSavesInFlight(), true);
    for (const call of calls) call.answer();
    await tick();
    assert.equal(hasSavesInFlight(), false);
  });

  it("waits for answers again when the page stays", async () => {
    const { calls, send } = network();
    sendWaitingSaves().done();
    const answered = send("/", save("[1]"));
    calls[0].answer();
    assert.equal(await (await answered).text(), "ok");
  });

  it("reloads a page brought back whole only if it stopped waiting for some answer", async () => {
    const { calls, send } = network();
    const page = new EventTarget() as unknown as Window;
    let reloads = 0;
    Object.assign(page, { setTimeout: (run: () => void) => setTimeout(run, 0), location: { reload: () => (reloads += 1) } });
    watchPageLeaving(page);
    const comeBack = () => page.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));

    page.dispatchEvent(new Event("pagehide"));
    await tick();
    comeBack();
    assert.equal(reloads, 0);

    const left = send("/", save("[1]"));
    page.dispatchEvent(new Event("pagehide"));
    await assert.rejects(left, PageLeftError);
    await tick();
    comeBack();
    assert.equal(reloads, 1);
    calls[0].answer();
    await tick();
  });
});
