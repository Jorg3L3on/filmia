import type { Platform, TitleKind } from "@/db/enums";
import type { AffinityLevel } from "@/lib/tonight/affinity";

/**
 * FIL-I65-5 · a title as the shelf and its card draw it (the shelf is Para ti's only deep view).
 * Moved here from the old engine so the shelf outlives it. `catalogId` is whatever key the page
 * uses for the title (the session keys titles by kind and TMDB id).
 */
export type ParaTiAffinity = { level: AffinityLevel; label: string; lowConfidence: boolean };

export type ShelfTitle = {
  catalogId: string;
  tmdbId: number;
  kind: TitleKind;
  name: string;
  year: number | null;
  posterPath: string | null;
  posterAmbient: string | null;
  runtimeMinutes: number | null;
  imdbRating: number | null;
  rtScore: number | null;
  /** Where it streams: the user's platform first, else the first known one. */
  platform: Platform | null;
  affinity: ParaTiAffinity | null;
  reason: string | null;
};
