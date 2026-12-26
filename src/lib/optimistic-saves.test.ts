import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  initialSaves,
  latestOnly,
  saveSettled,
  saveStarted,
  sendSave,
  serverSent,
  shownValue,
  unfinishedSaves,
  type Save,
} from "@/lib/optimistic-saves";

const deferred = () => {
  let resolve!: () => void;
  let reject!: (caught: Error) => void;
  const promise = new Promise<void>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
};
const save = (id: number, next: string): Save<string> => ({
  id,
  next,
  tag: null,
  settled: Promise.resolve({ ok: true }),
});
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("what a control shows while its saves travel (FIL-122)", () => {
  it("stays on the choice from the tap to the page refresh, with no step back", () => {
    const on = save(1, "on");
    const tapped = saveStarted(initialSaves("off"), on);
    const answered = saveSettled(tapped, on, true);
    const refreshed = serverSent(answered, "on");
    assert.deepEqual([tapped, answered, refreshed].map(shownValue), ["on", "on", "on"]);
    assert.equal(answered.inFlight.length, 0);
  });

  it("on/off/on ends on the last tap whatever order the answers come in", () => {
    const taps = [save(1, "on"), save(2, "off"), save(3, "on!")];
    for (const order of [[0, 1, 2], [2, 1, 0], [1, 2, 0], [2, 0, 1]]) {
      let state = taps.reduce(saveStarted<string>, initialSaves("off"));
      for (const index of order) {
        state = saveSettled(state, taps[index]!, true);
        assert.equal(shownValue(state), "on!", `order ${order.join()}`);
      }
    }
  });

  it("a failed save goes back to what the server has, never to an earlier guess", () => {
    const [first, second] = [save(1, "a"), save(2, "b")];
    const both = [first, second].reduce(saveStarted<string>, initialSaves("server"));
    assert.equal(shownValue(saveSettled(saveSettled(both, first, false), second, false)), "server");
    assert.equal(shownValue(saveSettled(saveSettled(both, second, false), first, false)), "server");
    assert.equal(shownValue(saveSettled(saveSettled(both, first, true), second, false)), "a");
  });

  it("a page that brings another value wins once nothing is on its way", () => {
    const tap = save(1, "mine");
    const moved = serverSent(saveStarted(initialSaves("old"), tap), "theirs");
    assert.equal(shownValue(moved), "mine");
    assert.equal(shownValue(saveSettled(moved, tap, false)), "theirs");
  });
});

describe("leaving and coming back before the answer (FIL-122)", () => {
  it("finds the pending choice, and forgets it once answered", async () => {
    const answer = deferred();
    const sent = sendSave("on", () => answer.promise, { key: "test:back", tag: "watchlist" });
    const back = initialSaves("off", unfinishedSaves<string>("test:back"));
    assert.equal(shownValue(back), "on");
    assert.equal(back.inFlight[0]?.tag, "watchlist");
    assert.equal(unfinishedSaves("test:other").length, 0);
    answer.resolve();
    assert.deepEqual(await sent.settled, { ok: true });
    assert.equal(unfinishedSaves("test:back").length, 0);
  });

  it("keeps the failure for whoever is looking, and never rejects on its own", async () => {
    const caught = new Error("No se pudo");
    const sent = sendSave("on", () => Promise.reject(caught), { key: "test:fail" });
    assert.deepEqual(await sent.settled, { ok: false, caught });
    assert.equal(unfinishedSaves("test:fail").length, 0);
  });
});

describe("latestOnly: actions that send the whole value", () => {
  const recorder = () => {
    const calls: { value: string; answer: ReturnType<typeof deferred> }[] = [];
    const send = latestOnly((value: string) => {
      const answer = deferred();
      calls.push({ value, answer });
      return answer.promise;
    });
    return { calls, send, values: () => calls.map((call) => call.value) };
  };

  it("five quick taps are two saves, never at once, and the last one is the fifth", async () => {
    const { calls, send, values } = recorder();
    const all = ["1", "2", "3", "4", "5"].map((value) => send(value));
    await flush();
    assert.deepEqual(values(), ["1"]);
    calls[0]!.answer.resolve();
    await flush();
    assert.deepEqual(values(), ["1", "5"]);
    calls[1]!.answer.resolve();
    await Promise.all(all);
    assert.deepEqual(values(), ["1", "5"]);
  });

  it("a failure with a newer save waiting takes the newer one's result", async () => {
    const { calls, send } = recorder();
    const [first, second] = [send("1"), send("2")];
    await flush();
    calls[0]!.answer.reject(new Error("drop"));
    await flush();
    calls[1]!.answer.resolve();
    await Promise.all([first, second]);
  });

  it("a failure with nothing behind it is told, and the next tap is sent", async () => {
    const { calls, send, values } = recorder();
    const first = send("1");
    calls[0]!.answer.reject(new Error("drop"));
    await assert.rejects(first, /drop/);
    void send("2");
    await flush();
    assert.deepEqual(values(), ["1", "2"]);
  });
});

describe("the shared hook never holds a page change (FIL-122)", () => {
  const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

  it("saves outside React transitions: an async one keeps every navigation waiting", () => {
    const hook = read("src/lib/use-optimistic-action.ts").replace(/\/\*\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(hook, /startTransition|useTransition|useOptimistic/);
  });

  it("the platform tiles stay free while a toggle saves", () => {
    const picker = read("src/components/StreamingPlatformPicker.tsx");
    assert.doesNotMatch(picker, /disabled=/);
    assert.match(picker, /latestOnly\(updateStreamingPlatforms\)/);
  });

  it("controls a person can come back to are named", () => {
    assert.match(read("src/components/TitleFichaActions.tsx"), /`ficha:\$\{titleId/);
    assert.match(read("src/components/TitleListsPanel.tsx"), /`listas:\$\{titleId\}`/);
    assert.match(read("src/components/SeriesStatusPanel.tsx"), /`serie:\$\{titleId\}`/);
    assert.match(read("src/components/StreamingPlatformPicker.tsx"), /"plataformas"/);
  });
});
