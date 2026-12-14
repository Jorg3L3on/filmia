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

export type SagaKnot = {
  tmdbId: number;
  /** «current» draws the orange ring (yours), «watched» the green knot, «pending» a hollow one. */
  state: SagaBarSegment["state"];
  watched: boolean;
  /** The stretch from this knot to the next is green: both parts were watched. */
  watchedToNext: boolean;
};

/** One knot per part on La saga's timeline (FIL-IDEA39), in release order. */
export const sagaTimelineKnots = (saga: Saga, progress: SagaProgress): SagaKnot[] => {
  const segments = sagaBarSegments(saga, progress);
  const watched = saga.parts.map((part) => Boolean(progress.byTmdbId[part.tmdbId]?.watched));
  return segments.map((segment, index) => ({
    ...segment,
    watched: watched[index],
    watchedToNext: watched[index] && Boolean(watched[index + 1]),
  }));
};

/** Past this many parts the timeline gets decade jumps. */
export const SAGA_DECADE_JUMPS_FROM = 8;

export type SagaDecadeJump = {
  decade: number;
  /** «60s», «2000s»: short enough for a row of chips. */
  label: string;
  /** The first part of that decade, in release order. */
  index: number;
};

const decadeLabel = (decade: number) => (decade < 2000 ? `${String(decade).slice(2)}s` : `${decade}s`);

/** Each decade's first part, only when the saga has more than eight parts; undated parts get none. */
export const sagaDecadeJumps = (saga: Pick<Saga, "parts">): SagaDecadeJump[] => {
  if (saga.parts.length <= SAGA_DECADE_JUMPS_FROM) {
    return [];
  }
  const jumps: SagaDecadeJump[] = [];
  saga.parts.forEach((part, index) => {
    if (part.year === null) return;
    const decade = Math.floor(part.year / 10) * 10;
    if (!jumps.some((jump) => jump.decade === decade)) {
      jumps.push({ decade, label: decadeLabel(decade), index });
    }
  });
  return jumps;
};
