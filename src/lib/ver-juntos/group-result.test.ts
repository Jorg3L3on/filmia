import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { groupResultOf, hasFinished, yesLabel, type GroupVotes } from "@/lib/ver-juntos/group-result";

const votes = (rows: Record<string, Record<string, boolean>>): GroupVotes => new Map(Object.entries(rows).map(([c, v]) => [c, new Map(Object.entries(v))]));

describe("Ver juntos group result (FIL-I94-3)", () => {
  const cards = ["a", "b", "c"];
  it("puts what everyone wants first and «Casi» below with the count", () => {
    const v = votes({
      a: { p1: true, p2: true, p3: true, p4: true, p5: true },
      b: { p1: true, p2: true, p3: true, p4: true, p5: false },
      c: { p1: false, p2: false, p3: true, p4: false, p5: false },
    });
    const r = groupResultOf(cards, v, ["p1", "p2", "p3", "p4", "p5"]);
    assert.deepEqual(r.everyone.map((s) => s.cardId), ["a"]);
    assert.deepEqual(r.casi.map((s) => yesLabel(s)), ["4 de 5 dijeron sí"]);
    assert.deepEqual(r.liked, []);
  });
  it("shows the result with two finished and ignores people still swiping", () => {
    const v = votes({ a: { p1: true, p2: true, p3: true }, b: { p1: true, p2: true }, c: { p1: false, p2: false } });
    const r = groupResultOf(cards, v, ["p1", "p2", "p3"]);
    assert.equal(r.finished, 2);
    assert.deepEqual(r.everyone.map((s) => s.cardId), ["a", "b"]);
    assert.equal(groupResultOf(cards, v, ["p1", "p3"]).finished, 1);
    assert.deepEqual(groupResultOf(cards, v, ["p1", "p3"]).everyone, []);
  });
  it("with no match lists the most liked cards", () => {
    const v = votes({ a: { p1: true, p2: false, p3: false }, b: { p1: true, p2: true, p3: false }, c: { p1: false, p2: false, p3: false } });
    const r = groupResultOf(cards, v, ["p1", "p2", "p3"]);
    assert.deepEqual(r.everyone, []);
    assert.deepEqual(r.liked.map((s) => [s.cardId, s.yes]), [["b", 2], ["a", 1]]);
  });
  it("a person has finished only after answering every card", () => {
    assert.equal(hasFinished("p1", cards, votes({ a: { p1: true }, b: { p1: true } })), false);
    assert.equal(hasFinished("p1", [], votes({})), false);
  });
});
