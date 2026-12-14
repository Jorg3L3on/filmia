import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { catalog, db, listItems, lists, titles } from "@/db";
import { TitleKind } from "@/db/enums";
import { WATCHLIST_SLUG } from "@/lib/lists";
import type { Saga } from "./index";
import { EMPTY_SAGA_PROGRESS, sagaProgressFrom, type SagaProgress, type SagaProgressRow } from "./progress-core";

/**
 * Your progress in a saga (FIL-I77-2), read from the database: the pure
 * reading is in `./progress-core`.
 */

/** Your watched parts and Quiero ver parts of a saga: two indexed reads. */
export const getSagaProgress = async (userId: string, saga: Saga): Promise<SagaProgress> => {
  const tmdbIds = saga.parts.map((part) => part.tmdbId);
  if (!userId || tmdbIds.length === 0) return EMPTY_SAGA_PROGRESS;
  const inSaga = and(eq(catalog.kind, TitleKind.MOVIE), inArray(catalog.tmdbId, tmdbIds));
  const [owned, queued] = await Promise.all([
    db
      .select({ tmdbId: catalog.tmdbId, watchedAt: titles.watchedAt })
      .from(titles)
      .innerJoin(catalog, eq(titles.catalogId, catalog.id))
      .where(and(eq(titles.userId, userId), inSaga)),
    db
      .select({ tmdbId: catalog.tmdbId })
      .from(listItems)
      .innerJoin(lists, eq(listItems.listId, lists.id))
      .innerJoin(catalog, eq(listItems.catalogId, catalog.id))
      .where(and(eq(lists.userId, userId), eq(lists.slug, WATCHLIST_SLUG), inSaga)),
  ]);
  const rows: SagaProgressRow[] = [
    ...owned.map((row) => ({ tmdbId: row.tmdbId, watched: row.watchedAt != null, inWatchlist: false })),
    ...queued.map((row) => ({ tmdbId: row.tmdbId, watched: false, inWatchlist: true })),
  ];
  return sagaProgressFrom(saga, rows);
};

export { EMPTY_SAGA_PROGRESS, type SagaPartProgress, type SagaProgress } from "./progress-core";
