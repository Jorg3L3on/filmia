import type { TitleKind } from "@/db/enums";
import { getTmdbMovieReleaseInfo } from "@/lib/tmdb";

/**
 * FIL-I84-2 · «estreno»: a title released this many days ago or less that already carries a
 * flatrate MX offer at its first look counts as an arrival. Older titles stay a baseline.
 */
export const PREMIERE_WINDOW_DAYS = 28;

const DAY_MS = 24 * 60 * 60 * 1000;

/** True when `releaseDate` (`YYYY-MM-DD`) falls in the last `PREMIERE_WINDOW_DAYS` days, today included. */
export const isRecentPremiere = (releaseDate: string | null | undefined, now: Date) => {
  if (!releaseDate || !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) {
    return false;
  }
  const released = Date.parse(`${releaseDate}T00:00:00Z`);
  if (Number.isNaN(released)) {
    return false;
  }
  const today = Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  const age = Math.round((today - released) / DAY_MS);
  return age >= 0 && age <= PREMIERE_WINDOW_DAYS;
};

/**
 * Only titles whose stored year is this one or the last can be a recent premiere: anything older
 * skips the extra TMDB lookup. An unknown year is looked up.
 */
export const mayBeRecentPremiere = (year: number | null, now: Date) =>
  year == null || year >= now.getUTCFullYear() - 1;

/**
 * The release date the premiere rule reads. Movies only: TMDB's `release_date`. Series have no
 * stamp by premiere (a new season of an old series would not be a new title); they keep the
 * daily revision and the crawl.
 */
export const loadPremiereDate = async (tmdbId: number, kind: TitleKind): Promise<string | null> => {
  if (kind !== "MOVIE") {
    return null;
  }
  try {
    return (await getTmdbMovieReleaseInfo(tmdbId))?.releaseDate ?? null;
  } catch {
    return null;
  }
};
