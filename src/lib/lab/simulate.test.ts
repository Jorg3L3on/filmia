import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { seededRandom, simulate, type LabQuestion, type SessionModel, type Side } from "@/lib/lab/simulate";
import type { LabEvidence, LabTitle, Ranker } from "@/lib/lab/types";

/**
 * A toy engine over one dial (the year): each question halves the range in play at the weighted
 * median; an answer pushes the wrong side down by a fixed amount.
 */
const yearModel = (pool: readonly LabTitle[]): SessionModel<{ scores: Float64Array; asked: number; lo: number; hi: number }> => {
  const year = (index: number) => pool[index]!.year;
  return {
    start: (base) => ({ scores: Float64Array.from(base), asked: 0, lo: 1900, hi: 2030 }),
    next: (state) => (state.asked >= 6 ? null : { dial: "year", split: (state.lo + state.hi) / 2 }),
    answer: (state, question, side) => {
      if (side === "skip") return { ...state, asked: state.asked + 1 };
      const scores = Float64Array.from(state.scores, (score, index) => {
        const value = year(index);
        if (value == null) return score;
        const high = value >= question.split;
        return high === (side === "high") ? score : score - 10;
      });
      return {
        scores,
        asked: state.asked + 1,
        lo: side === "high" ? question.split : state.lo,
        hi: side === "low" ? question.split : state.hi,
      };
    },
    scores: (state) => state.scores,
    sideOf: (index: number, question: LabQuestion): Side | null => {
      const value = year(index);
      return value == null ? null : value >= question.split ? "high" : "low";
    },
  };
};

const flat: Ranker = { id: "flat", label: "Flat", score: ({ pool }) => new Float64Array(pool.length) };

const data = () => {
  const pool: LabTitle[] = Array.from({ length: 600 }, (_, index) => ({ id: `p${index}`, imdbRating: null, imdbVotes: null, year: 1900 + (index % 130), runtimeMinutes: null }));
  const library: LabEvidence[] = Array.from({ length: 40 }, (_, index) => ({ id: `s${index}`, saved: true, rating: null, implied: false }));
  const libraryTitles = new Map(library.map((entry, index) => [entry.id, { id: entry.id, imdbRating: null, imdbVotes: null, year: 1905 + index * 3, runtimeMinutes: null }]));
  return { pool, library, libraryTitles };
};

describe("lab session simulation (FIL-I65-1)", () => {
  it("returns counts after 0..N answers and truthful answers pull the hidden title up", async () => {
    const counts = await simulate(data(), flat, yearModel, { answers: 5 });
    assert.equal(counts.length, 6);
    for (const step of counts) assert.equal(step.hidden, 40);
    const medians = counts.map((step) => [...step.ranks].sort((a, b) => a - b)[20]!);
    for (let step = 1; step < medians.length; step += 1) assert.ok(medians[step]! <= medians[step - 1]!, `median went up at ${step}`);
    assert.ok(counts[5]!.top50 > counts[0]!.top50);
  });

  it("is deterministic and noise makes it worse", async () => {
    const clean = await simulate(data(), flat, yearModel, { answers: 5, seed: "x" });
    const noisyA = await simulate(data(), flat, yearModel, { answers: 5, noise: 0.4, seed: "x" });
    const noisyB = await simulate(data(), flat, yearModel, { answers: 5, noise: 0.4, seed: "x" });
    assert.deepEqual(noisyA.map((step) => step.ranks), noisyB.map((step) => step.ranks));
    assert.ok(noisyA[5]!.top50 < clean[5]!.top50);
  });

  it("seeds a repeatable generator", () => {
    const a = seededRandom("s");
    const b = seededRandom("s");
    const values = Array.from({ length: 5 }, () => a());
    assert.deepEqual(values, Array.from({ length: 5 }, () => b()));
    assert.ok(values.every((value) => value >= 0 && value < 1));
  });
});
