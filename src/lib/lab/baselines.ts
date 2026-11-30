import type { LabTitle, Ranker } from "@/lib/lab/types";

/**
 * FIL-I65-1 · the permanent baselines every new ranking must beat. They read the catalog only,
 * never the person: the same order for everyone.
 */

/** IMDb counts as a rating from this many votes (doc «Trial method»: quality). */
export const QUALITY_MIN_VOTES = 1000;
/** A rating with too few votes, or none, sits below every trusted one. */
export const QUALITY_DEFAULT = 5;

export const qualityOf = (title: Pick<LabTitle, "imdbRating" | "imdbVotes">) =>
  title.imdbRating != null && (title.imdbVotes ?? 0) >= QUALITY_MIN_VOTES ? title.imdbRating : QUALITY_DEFAULT;

/** How well known: log10(votes + 10). */
export const popularityOf = (title: Pick<LabTitle, "imdbVotes">) => Math.log10((title.imdbVotes ?? 0) + 10);

const byTitle = (id: string, label: string, of: (title: LabTitle) => number): Ranker => ({
  id,
  label,
  score: ({ pool }) => Float64Array.from(pool, of),
});

export const imdbOrder = byTitle("imdb", "Orden de IMDb", qualityOf);
export const popularityOrder = byTitle("popularidad", "Lo más visto", popularityOf);

export const BASELINES: readonly Ranker[] = [imdbOrder, popularityOrder];
