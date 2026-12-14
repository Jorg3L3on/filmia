import { cache } from "react";
import { TitleKind } from "@/db/enums";
import { getTmdbMovieCollection, isTmdbConfigured } from "@/lib/tmdb";
import { parseSaga, type Saga, type TmdbCollectionPayload } from "./index";

type CollectionReader = (tmdbId: number) => Promise<TmdbCollectionPayload | null>;

/**
 * The saga of a film through `readCollection`: null for a series, a film in no
 * collection, a collection of one, or any error. Never throws, so the ficha
 * can stream it without an error boundary.
 */
export const readSaga = async (
  tmdbId: number | null,
  kind: TitleKind,
  readCollection: CollectionReader,
): Promise<Saga | null> => {
  if (!tmdbId || kind !== TitleKind.MOVIE) {
    return null;
  }
  try {
    return parseSaga(await readCollection(tmdbId), tmdbId);
  } catch {
    return null;
  }
};

/**
 * The ficha's saga (FIL-I77): TMDB's collection, read through the TMDB cache.
 * One read per request, shared by the hero pill and the section; the ficha
 * streams it behind its own Suspense and never waits for it.
 */
export const getFichaSaga = cache(
  async (tmdbId: number | null, kind: TitleKind): Promise<Saga | null> =>
    isTmdbConfigured() ? readSaga(tmdbId, kind, getTmdbMovieCollection) : null,
);
