import { buildFolds, countRank, emptyCounts, hash32, rankOf, type HoldoutInput } from "@/lib/lab/holdout";
import type { RankCounts, Ranker } from "@/lib/lab/types";

/**
 * FIL-I65-1 · the session test of the trial: for each hidden title, start from a base ranking,
 * ask up to N two-option questions and answer each the way the hidden title would (wrong with
 * probability `noise`), recording where it lands after 0..N answers. The question and update
 * rules are parameters: phase 4 supplies the real engine.
 */

export type Side = "high" | "low";

/** One two-option question: which side of `split` on `dial`. */
export type LabQuestion = { dial: string; split: number };

/**
 * The engine under test, over one pool. `start` takes the base scores (aligned with the pool);
 * the state is the engine's own. `sideOf` says how the title at a pool index would answer
 * (null: it has no value on that dial, so the person skips).
 */
export type SessionModel<S> = {
  start(base: Float64Array): S;
  next(state: S): LabQuestion | null;
  answer(state: S, question: LabQuestion, side: Side | "skip"): S;
  scores(state: S): Float64Array;
  sideOf(index: number, question: LabQuestion): Side | null;
};

/** Builds the session model for one fold's pool (the pool changes per fold). */
export type SessionFactory<S> = (pool: Parameters<Ranker["score"]>[0]["pool"]) => SessionModel<S>;

/** A small seeded generator (mulberry32): the same noise on every run. */
export const seededRandom = (seed: string) => {
  let state = hash32(seed) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

export type SimulateOptions = {
  /** Questions per session (counts are kept after 0..answers). */
  answers: number;
  /** Probability that an answer is flipped. */
  noise?: number;
  seed?: string;
};

/** Counts after 0, 1, … `answers` answers (index = number of answers given). */
export const simulate = async <S>(
  input: HoldoutInput,
  base: Ranker,
  factory: SessionFactory<S>,
  options: SimulateOptions,
): Promise<RankCounts[]> => {
  const steps = Math.max(0, Math.floor(options.answers));
  const noise = options.noise ?? 0;
  const random = seededRandom(options.seed ?? "lab");
  const counts = Array.from({ length: steps + 1 }, emptyCounts);
  for (const fold of buildFolds(input)) {
    const baseScores = await base.score({ evidence: fold.evidence, hidden: fold.hidden, pool: fold.pool });
    const model = factory(fold.pool);
    for (const at of fold.hiddenAt) {
      let state = model.start(baseScores);
      countRank(counts[0]!, rankOf(model.scores(state), fold.pool, at));
      for (let step = 1; step <= steps; step += 1) {
        const question = model.next(state);
        if (question) {
          const truth = model.sideOf(at, question);
          const side: Side | "skip" = truth == null ? "skip" : random() < noise ? (truth === "high" ? "low" : "high") : truth;
          state = model.answer(state, question, side);
        }
        countRank(counts[step]!, rankOf(model.scores(state), fold.pool, at));
      }
    }
  }
  return counts;
};
