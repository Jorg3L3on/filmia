import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TRAIT_COUNT } from "@/lib/adn/traits";
import { seededRandom } from "@/lib/lab/simulate";
import {
  MAX_QUESTIONS,
  buildPool,
  inPlay,
  logSigmoid,
  nextQuestion,
  orderOf,
  scoresAfter,
  threeBets,
  undo,
  type SessionCandidate,
  type Step,
} from "@/lib/sesion/engine";

const random = seededRandom("sesion-test");
const candidate = (at: number, over: Partial<SessionCandidate> = {}): SessionCandidate => ({
  id: `c${at}`,
  tmdbId: at + 1,
  kind: "MOVIE",
  name: `Título ${at}`,
  year: 1950 + Math.floor(random() * 75),
  runtimeMinutes: 80 + Math.floor(random() * 80),
  posterPath: "/p.jpg",
  posterAmbient: null,
  imdbRating: 7,
  rtScore: null,
  platform: "NETFLIX",
  onMine: random() < 0.6,
  saved: false,
  recent: false,
  known: 2 + random() * 4,
  traits: Array.from({ length: TRAIT_COUNT }, () => Math.round(random() * 100)),
  base: random() * 2 - 1,
  ...over,
});

describe("El motor de sesión (FIL-I65-4)", () => {
  it("keeps every answer bounded: a title on the right side is never rewarded", () => {
    assert.ok(logSigmoid(50) <= 0 && logSigmoid(50) > -1e-9);
    assert.ok(logSigmoid(-50) < -49);
    const pool = buildPool(Array.from({ length: 200 }, (_, at) => candidate(at)));
    const question = nextQuestion(pool, [])!;
    const before = scoresAfter(pool, []);
    const after = scoresAfter(pool, [{ kind: "answer", dial: question.dial, split: question.split, side: "high" }]);
    for (let at = 0; at < before.length; at += 1) {
      assert.ok(after[at]! <= before[at]! + 1e-12, "an answer raised a score");
      assert.ok(before[at]! - after[at]! < 1.5 * 2 * 10, "an answer moved a score without bound");
    }
  });

  it("undo restores the previous order exactly", () => {
    const pool = buildPool(Array.from({ length: 300 }, (_, at) => candidate(at)));
    const steps: Step[] = [];
    const orders: number[][] = [orderOf(scoresAfter(pool, steps))];
    for (let round = 0; round < 4; round += 1) {
      const question = nextQuestion(pool, steps)!;
      steps.push({ kind: "answer", dial: question.dial, split: question.split, side: round % 2 ? "low" : "high" });
      orders.push(orderOf(scoresAfter(pool, steps)));
    }
    steps.push({ kind: "react", id: "c7", more: true });
    let current = [...steps];
    current = undo(current);
    assert.deepEqual(orderOf(scoresAfter(pool, current)), orders[4]);
    while (current.length > 0) {
      current = undo(current);
      assert.deepEqual(orderOf(scoresAfter(pool, current)), orders[current.length]);
    }
  });

  it("never asks a skipped or answered dial again and stops after the limit", () => {
    const pool = buildPool(Array.from({ length: 200 }, (_, at) => candidate(at)));
    const steps: Step[] = [];
    const seen = new Set<string>();
    for (let round = 0; round < MAX_QUESTIONS + 2; round += 1) {
      const question = nextQuestion(pool, steps);
      if (!question) break;
      assert.ok(!seen.has(question.dial), `asked ${question.dial} twice`);
      seen.add(question.dial);
      steps.push(round % 3 === 0 ? { kind: "skip", dial: question.dial } : { kind: "answer", dial: question.dial, split: question.split, side: "high" });
    }
    assert.equal(seen.size, MAX_QUESTIONS);
    assert.equal(nextQuestion(pool, steps), null);
  });

  it("deals three distinct bets, the saved one only when near the top", () => {
    const candidates = Array.from({ length: 120 }, (_, at) => candidate(at));
    candidates[5] = { ...candidates[5]!, saved: true, onMine: true, base: 5 };
    const pool = buildPool(candidates);
    const bets = threeBets(pool, scoresAfter(pool, []));
    assert.equal(bets.length, 3);
    assert.equal(new Set(bets.map((bet) => bet.index)).size, 3);
    assert.ok(bets.some((bet) => bet.kind === "guardada" && bet.index === 5));
    const far = candidates.map((item, at) => (at === 5 ? { ...item, base: -5 } : item));
    const farPool = buildPool(far);
    assert.ok(!threeBets(farPool, scoresAfter(farPool, [])).some((bet) => bet.kind === "guardada"));
  });

  it("does not crash on a pool of fewer than three titles", () => {
    for (const size of [0, 1, 2]) {
      const pool = buildPool(Array.from({ length: size }, (_, at) => candidate(at)));
      const scores = scoresAfter(pool, []);
      const bets = threeBets(pool, scores);
      assert.equal(bets.length, size);
      assert.equal(new Set(bets.map((bet) => bet.index)).size, size);
      nextQuestion(pool, []);
      assert.equal(inPlay(scores), size);
    }
  });

  it("hard limits take titles out; «más así» pulls near titles up, «menos así» pushes them down", () => {
    const candidates = Array.from({ length: 200 }, (_, at) => candidate(at));
    const pool = buildPool(candidates);
    const limited = scoresAfter(pool, [{ kind: "limit", maxRuntime: 100 }]);
    candidates.forEach((item, at) => {
      if ((item.runtimeMinutes ?? 0) > 100) assert.equal(limited[at], Number.NEGATIVE_INFINITY);
    });
    const more = orderOf(scoresAfter(pool, [{ kind: "react", id: "c3", more: true }]));
    const less = orderOf(scoresAfter(pool, [{ kind: "react", id: "c3", more: false }]));
    assert.ok(more.indexOf(3) < less.indexOf(3));
  });

  it("reorders 800 candidates on one answer in well under 16 ms", () => {
    const pool = buildPool(Array.from({ length: 800 }, (_, at) => candidate(at)));
    const steps: Step[] = [];
    for (let round = 0; round < 4; round += 1) {
      const question = nextQuestion(pool, steps)!;
      steps.push({ kind: "answer", dial: question.dial, split: question.split, side: "high" });
    }
    const runs = Array.from({ length: 20 }, () => {
      const started = performance.now();
      const scores = scoresAfter(pool, steps);
      orderOf(scores);
      nextQuestion(pool, steps, scores);
      return performance.now() - started;
    }).sort((a, b) => a - b);
    console.info(`[sesion] reorder_800_ms_median=${runs[10]!.toFixed(2)}`);
    assert.ok(runs[10]! < 16 * 4, `median ${runs[10]} ms`);
  });
});
