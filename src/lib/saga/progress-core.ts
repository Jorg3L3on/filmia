import type { Saga } from "./index";

/**
 * Where you are in a saga (FIL-I77-2): «Estás en la parte X de Y · Viste N»,
 * and per part whether you watched it or have it in Quiero ver, read from
 * your Title rows and your Quiero ver list. Pure; the database read is
 * in `./progress`.
 */

export type SagaPartProgress = {
  watched: boolean;
  inWatchlist: boolean;
};

export type SagaProgress = {
  /** Keyed by the part's TMDB id; a part you have no Title for is missing. */
  byTmdbId: Record<number, SagaPartProgress>;
  watchedCount: number;
};

export const EMPTY_SAGA_PROGRESS: SagaProgress = { byTmdbId: {}, watchedCount: 0 };

/** One of your rows for a film: watched once (`watchedAt`), or in Quiero ver. */
export type SagaProgressRow = {
  tmdbId: number;
  watched: boolean;
  inWatchlist: boolean;
};

/** Your progress over the saga's parts; rows for films outside the saga are ignored. */
export const sagaProgressFrom = (saga: Saga, rows: readonly SagaProgressRow[]): SagaProgress => {
  const inSaga = new Set(saga.parts.map((part) => part.tmdbId));
  const byTmdbId: Record<number, SagaPartProgress> = {};
  for (const row of rows) {
    if (!inSaga.has(row.tmdbId)) continue;
    const prev = byTmdbId[row.tmdbId] ?? { watched: false, inWatchlist: false };
    byTmdbId[row.tmdbId] = {
      watched: prev.watched || row.watched,
      inWatchlist: prev.inWatchlist || row.inWatchlist,
    };
  }
  const watchedCount = saga.parts.filter((part) => byTmdbId[part.tmdbId]?.watched).length;
  return { byTmdbId, watchedCount };
};

/** «Estás en la parte 2 de 4 · Viste 1». */
export const sagaProgressLine = (saga: Saga, progress: SagaProgress) =>
  `Estás en la parte ${saga.currentPart} de ${saga.parts.length} · Viste ${progress.watchedCount}`;

export type SagaBarSegment = { tmdbId: number; state: "current" | "watched" | "pending" };

/** One segment per part: the open film is «current» (naranja) even when watched. */
export const sagaBarSegments = (saga: Saga, progress: SagaProgress): SagaBarSegment[] =>
  saga.parts.map((part) => ({
    tmdbId: part.tmdbId,
    state: part.current ? "current" : progress.byTmdbId[part.tmdbId]?.watched ? "watched" : "pending",
  }));
