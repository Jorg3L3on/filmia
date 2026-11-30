import { CUTOFFS, type LabEvidence, type LabTitle, type RankCounts, type Ranker } from "@/lib/lab/types";

/**
 * FIL-I65-1 · the hold-out test of the 2026-11-29 trial (doc «Trial method» on FIL-I65).
 *
 * The person's saved titles are split in k folds by a hash of the catalog id (the same split on
 * every run). For each fold: evidence = the rest of the library, pool = every unowned title plus
 * that fold's hidden titles; the ranking orders the pool and the lab records where each hidden
 * title landed. Pure: the caller loads the library and the pool.
 */

export const DEFAULT_FOLDS = 5;

/** FNV-1a over the id, as a number in [0, 2^32). Stable across runs and machines. */
export const hash32 = (value: string) => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

/** Which fold a catalog id falls in. */
export const foldOf = (id: string, folds = DEFAULT_FOLDS) => hash32(`fold:${id}`) % folds;

/** Empty counts. */
export const emptyCounts = (): RankCounts => ({ hidden: 0, top3: 0, top10: 0, top24: 0, top50: 0, ranks: [] });

/** Adds one hidden title's rank (1 = first) to the counts. */
export const countRank = (counts: RankCounts, rank: number) => {
  counts.hidden += 1;
  counts.ranks.push(rank);
  const [c3, c10, c24, c50] = CUTOFFS;
  if (rank <= c3) counts.top3 += 1;
  if (rank <= c10) counts.top10 += 1;
  if (rank <= c24) counts.top24 += 1;
  if (rank <= c50) counts.top50 += 1;
};

export const mergeCounts = (into: RankCounts, from: RankCounts) => {
  into.hidden += from.hidden;
  into.top3 += from.top3;
  into.top10 += from.top10;
  into.top24 += from.top24;
  into.top50 += from.top50;
  into.ranks.push(...from.ranks);
  return into;
};

export const medianOf = (values: readonly number[]) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};

/**
 * The rank (1 = first) of pool index `target` under `scores`: one plus how many titles score
 * higher, ties broken by the id hash so equal scores never favour the hidden title.
 */
export const rankOf = (scores: Float64Array, pool: readonly LabTitle[], target: number) => {
  const own = scores[target]!;
  const ownTie = hash32(pool[target]!.id);
  let ahead = 0;
  for (let index = 0; index < scores.length; index += 1) {
    if (index === target) continue;
    const score = scores[index]!;
    if (score > own || (score === own && hash32(pool[index]!.id) < ownTie)) ahead += 1;
  }
  return ahead + 1;
};

export type HoldoutInput = {
  /** The whole library (evidence and targets together). */
  library: readonly LabEvidence[];
  /** Catalog facts of the library titles that may be hidden (they join the pool when hidden). */
  libraryTitles: ReadonlyMap<string, LabTitle>;
  /** Every unowned title a ranking may show. */
  pool: readonly LabTitle[];
  /** Which library entries are hidden; default: the saved ones. */
  isTarget?: (entry: LabEvidence) => boolean;
  folds?: number;
};

export type Fold = { index: number; evidence: LabEvidence[]; hidden: Set<string>; pool: LabTitle[]; hiddenAt: number[] };

/** The k folds of one library: evidence, hidden ids, the pool with the hidden titles appended. */
export const buildFolds = (input: HoldoutInput): Fold[] => {
  const folds = input.folds ?? DEFAULT_FOLDS;
  const isTarget = input.isTarget ?? ((entry: LabEvidence) => entry.saved);
  const out: Fold[] = [];
  for (let index = 0; index < folds; index += 1) {
    const targets = input.library.filter((entry) => isTarget(entry) && foldOf(entry.id, folds) === index && input.libraryTitles.has(entry.id));
    if (targets.length === 0) continue;
    const hidden = new Set(targets.map((entry) => entry.id));
    const pool = [...input.pool, ...targets.map((entry) => input.libraryTitles.get(entry.id)!)];
    const hiddenAt = targets.map((_, offset) => input.pool.length + offset);
    out.push({ index, evidence: input.library.filter((entry) => !hidden.has(entry.id)), hidden, pool, hiddenAt });
  }
  return out;
};

/** Runs one ranking over every fold and returns where the hidden titles landed. */
export const holdout = async (input: HoldoutInput, ranker: Ranker): Promise<RankCounts> => {
  const counts = emptyCounts();
  for (const fold of buildFolds(input)) {
    const scores = await ranker.score({ evidence: fold.evidence, hidden: fold.hidden, pool: fold.pool });
    if (scores.length !== fold.pool.length) {
      throw new Error(`La clasificación ${ranker.id} devolvió ${scores.length} puntajes para ${fold.pool.length} títulos.`);
    }
    for (const at of fold.hiddenAt) countRank(counts, rankOf(scores, fold.pool, at));
  }
  return counts;
};
