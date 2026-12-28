import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createPickSync } from "./pick-sync";
import { yearChanges, type YearGridSelection } from "./year-grid";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A slow account: every save waits for `answer()`. */
const slowAccount = () => {
  const sent: [string, string][] = [];
  const waiting: { ok: () => void; fail: () => void }[] = [];
  return {
    sent,
    send: (from: string, to: string) =>
      new Promise<string>((resolve, reject) => {
        sent.push([from, to]);
        waiting.push({ ok: () => resolve(to), fail: () => reject(new Error("sin red")) });
      }),
    answer: async (how: "ok" | "fail" = "ok") => {
      waiting.shift()?.[how]();
      await tick();
    },
  };
};

describe("what is saved in the Bienvenida is what the screen shows (FIL-144)", () => {
  it("three quick taps end where the last one left it, one save at a time", async () => {
    const account = slowAccount();
    const sync = createPickSync({ saved: "nada", same: Object.is, send: account.send, onFailed: () => assert.fail() });
    sync.want("vista");
    await tick();
    sync.want("favorita");
    sync.want("nada");
    assert.deepEqual(account.sent, [["nada", "vista"]]);
    await account.answer();
    assert.deepEqual(account.sent, [["nada", "vista"], ["vista", "nada"]]);
    await account.answer();
    await sync.idle();
    assert.equal(sync.wanted(), "nada");
  });

  it("goes back to what the account holds when a save fails, and the next tap works", async () => {
    const account = slowAccount();
    const seen: string[] = [];
    const sync = createPickSync({ saved: "nada", same: Object.is, send: account.send, onFailed: (saved) => seen.push(saved) });
    sync.want("vista");
    await tick();
    await account.answer("fail");
    assert.deepEqual(seen, ["nada"]);
    assert.equal(sync.wanted(), "nada");
    sync.want("vista");
    await tick();
    await account.answer();
    await sync.idle();
    assert.deepEqual(account.sent, [["nada", "vista"], ["nada", "vista"]]);
  });

  it("asking for what is already saved sends nothing and never leaves it busy", async () => {
    const account = slowAccount();
    const sync = createPickSync({ saved: "nada", same: Object.is, send: account.send, onFailed: () => assert.fail() });
    sync.want("nada");
    await sync.idle();
    sync.want("vista");
    await tick();
    assert.equal(account.sent.length, 1);
    await account.answer();
    await sync.idle();
  });

  it("idle waits for the taps made while something was on its way", async () => {
    const account = slowAccount();
    const sync = createPickSync({ saved: "a", same: Object.is, send: account.send, onFailed: () => assert.fail() });
    sync.want("b");
    await tick();
    let done = false;
    void sync.idle().then(() => (done = true));
    sync.want("c");
    await account.answer();
    assert.equal(done, false);
    await account.answer();
    assert.equal(done, true);
  });
});

describe("yearChanges", () => {
  const pick = (seen: number[], favoriteTmdbId: number | null): YearGridSelection => ({ seen: new Set(seen), favoriteTmdbId });

  it("sends only what is different", () => {
    assert.deepEqual(yearChanges(pick([1, 2], 2), pick([1, 2], 2)), []);
    assert.deepEqual(yearChanges(pick([1, 2], 2), pick([1], null)), [{ tmdbId: 2, to: "none" }]);
  });

  it("takes the old favourite down before crowning the new one", () => {
    assert.deepEqual(yearChanges(pick([1, 2], 2), pick([1, 2], 1)), [{ tmdbId: 2, to: "seen" }, { tmdbId: 1, to: "favorite" }]);
  });
});
