import { cache } from "react";
import type { TitleKind } from "@/db/enums";
import { parseSaga, type Saga } from "@/lib/saga";
import { getTmdbMovieCollection, isTmdbConfigured } from "@/lib/tmdb";

/**
 * The ficha's saga (FIL-IDEA38): null for a series, without TMDB, when the
 * film is in no collection, or on any error. The ficha streams it behind its
 * own Suspense and never waits for it.
 */
export const getFichaSaga = cache(
  async (tmdbId: number | null, kind: TitleKind): Promise<Saga | null> => {
    if (!tmdbId || kind !== "MOVIE" || !isTmdbConfigured()) {
      return null;
    }
    try {
      return parseSaga(await getTmdbMovieCollection(tmdbId), tmdbId);
    } catch {
      return null;
    }
  },
);
