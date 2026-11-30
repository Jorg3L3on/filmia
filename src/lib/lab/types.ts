/**
 * FIL-I65-1 · El laboratorio: the shapes every lab test shares. Pure: no database, no network.
 *
 * A ranking orders a pool of catalog titles for one person from the rest of their library (the
 * evidence). The lab hides some of the person's saved titles, puts them back in the pool and
 * counts where they land. Nothing here carries a title's name: ids go in, counts come out.
 */

/** One catalog title the lab can rank: id plus the plain facts the baselines read. */
export type LabTitle = {
  /** Catalog id. */
  id: string;
  imdbRating: number | null;
  imdbVotes: number | null;
  year: number | null;
  runtimeMinutes: number | null;
};

/** One entry of the person's library, as evidence for a ranking. */
export type LabEvidence = {
  /** Catalog id. */
  id: string;
  /** In the library but not watched: saved for later. */
  saved: boolean;
  /** The person's stars (1–10), or a game answer when `implied`; null when not rated. */
  rating: number | null;
  /** The rating came from a game answer («¿Las viste?»), not from stars. */
  implied: boolean;
};

/** What a ranking sees for one fold: the library without the hidden titles, and the pool. */
export type RankInput = {
  evidence: readonly LabEvidence[];
  /** The hidden titles (in the pool, out of the evidence). Rankings must not read them as evidence. */
  hidden: ReadonlySet<string>;
  pool: readonly LabTitle[];
};

/**
 * A ranking: one score per pool title, aligned with `input.pool`, higher first. A title the
 * ranking cannot show at all gets `-Infinity` (it lands after everything it can show).
 */
export type Ranker = {
  id: string;
  label: string;
  score(input: RankInput): Float64Array | Promise<Float64Array>;
};

/** Where the hidden titles landed: counts for the cutoffs and every rank (1 = first). */
export type RankCounts = {
  hidden: number;
  top3: number;
  top10: number;
  /** «First screen» = top 24. */
  top24: number;
  top50: number;
  ranks: number[];
};

export const FIRST_SCREEN = 24;
export const CUTOFFS = [3, 10, FIRST_SCREEN, 50] as const;
