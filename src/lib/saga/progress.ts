import type { Saga } from "./index";

/**
 * Where you are in a saga (FIL-I77-2): «Estás en la parte X de Y · Viste N»,
 * and per part whether you watched it or have it in Quiero ver, read from
 * your Title rows. Skeleton: wired into the section, always empty for now.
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

export const getSagaProgress = async (userId: string, saga: Saga): Promise<SagaProgress> => {
  void userId;
  void saga;
  return EMPTY_SAGA_PROGRESS;
};
