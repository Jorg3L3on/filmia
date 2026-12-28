import type { FilmographyEntry } from "@/lib/person-filmography";

/**
 * «Lo que sigue» y «Si te gustó» de la ficha de una película ya vista (FIL-I95-5).
 * Pure picks over data the page already read; each returns null or [] when there
 * is nothing true to show, so the section never appears with made-up content.
 */

export type DirectorNext = { entry: FilmographyEntry; upcoming: boolean };

/**
 * The director's next film: the soonest announced one with a date; else their
 * latest released film that you have not watched. Never this film, nor one the page already
 * shows (`shown`: the parts of its saga, FIL-145).
 */
export const directorNext = (
  filmography: { entries: readonly FilmographyEntry[]; upcoming: readonly FilmographyEntry[] } | null,
  currentTmdbId: number | null,
  watched: ReadonlySet<number>,
  shown: ReadonlySet<number> = new Set(),
): DirectorNext | null => {
  if (!filmography) {
    return null;
  }
  const movie = (entry: FilmographyEntry) =>
    entry.kind === "MOVIE" && entry.tmdbId !== currentTmdbId && !watched.has(entry.tmdbId) && !shown.has(entry.tmdbId);
  const soon = filmography.upcoming.find((entry) => movie(entry) && entry.date);
  if (soon) {
    return { entry: soon, upcoming: true };
  }
  const latest = filmography.entries.find(movie);
  return latest ? { entry: latest, upcoming: false } : null;
};

export const SIMILAR_LIMIT = 3;

/** Up to three recommendations you can stream on your platforms, in TMDB's order, not watched, not this film, not already on the page. */
export const pickSimilar = <T extends { tmdbId: number }>(
  candidates: readonly T[],
  currentTmdbId: number | null,
  watched: ReadonlySet<number>,
  onMyPlatforms: ReadonlySet<number>,
  shown: ReadonlySet<number> = new Set(),
): T[] => {
  const seen = new Set<number>();
  const picked: T[] = [];
  for (const candidate of candidates) {
    if (
      candidate.tmdbId === currentTmdbId ||
      watched.has(candidate.tmdbId) ||
      shown.has(candidate.tmdbId) ||
      !onMyPlatforms.has(candidate.tmdbId) ||
      seen.has(candidate.tmdbId)
    ) {
      continue;
    }
    seen.add(candidate.tmdbId);
    picked.push(candidate);
    if (picked.length === SIMILAR_LIMIT) {
      break;
    }
  }
  return picked;
};

/** A date after today (both `YYYY-MM-DD`): not out yet, so the button says «Avísame». */
export const notOutYet = (date: string | null | undefined, today: string): boolean => Boolean(date) && (date as string) > today;
