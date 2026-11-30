import { loadFeatureSpace } from "@/lib/lectura/store";
import { evidenceWeight, readTaste, type Evidence } from "@/lib/lectura/taste";
import type { Ranker } from "@/lib/lab/types";

/**
 * FIL-I65-3 · La lectura as a lab ranking: for each fold, the person's evidence (the hidden titles
 * left out) read against the fold's pool. Titles outside the feature space (no poster) cannot be
 * shown and land last.
 */
export const LECTURA_ID = "lectura";
export const LECTURA_LABEL = "La lectura";

export const lecturaRanker = async (): Promise<Ranker> => {
  const { space } = await loadFeatureSpace();
  // The holdout and each simulated session read the same folds: one reading per fold is enough.
  const memo = new Map<string, Float64Array>();
  return {
    id: LECTURA_ID,
    label: LECTURA_LABEL,
    score: ({ evidence, hidden, pool }) => {
      const key = `${pool.length}:${[...hidden].sort().join(",")}`;
      const known = memo.get(key);
      if (known) return known;
      const rows: Evidence[] = evidence.flatMap((entry) => {
        const row = space.index.get(entry.id);
        const weight = evidenceWeight(entry);
        return row == null || weight === 0 ? [] : [{ row, weight }];
      });
      const candidates: number[] = [];
      const at: number[] = [];
      pool.forEach((title, index) => {
        const row = space.index.get(title.id);
        if (row != null) {
          candidates.push(row);
          at.push(index);
        }
      });
      const reading = readTaste(space, rows, candidates);
      const scores = new Float64Array(pool.length).fill(Number.NEGATIVE_INFINITY);
      at.forEach((index, k) => {
        scores[index] = reading.scores[k]!;
      });
      memo.set(key, scores);
      return scores;
    },
  };
};
