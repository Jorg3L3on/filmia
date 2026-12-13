import { and, exists, gte, isNull, lt, or, sql } from "drizzle-orm";
import { catalog, cinemaReleases, db, serviceCharts, titles } from "@/db";
import { premiereSinceYear } from "@/lib/recien-llego";
import { runPool } from "@/lib/run-pool";
import { WATCH_PROVIDERS_CACHE_TTL_MS } from "@/lib/watch-providers";
import { refreshWatchProvidersMx } from "@/lib/watch-providers-cache";

/**
 * Titles looked up per daily run (FIL-I75-4: was 150). One TMDB call each, so 450 a day sits far
 * under TMDB's free limit (about 50 requests per second, no daily cap): at 8 at a time the run
 * takes well under a minute.
 */
export const WATCH_PROVIDERS_REFRESH_BATCH = 450;
const WATCH_PROVIDERS_REFRESH_CONCURRENCY = 8;
/** Premieres and titles popular in Mexico are looked at every two days, the rest weekly. */
export const WATCH_PROVIDERS_HOT_TTL_MS = 2 * 24 * 60 * 60 * 1000;

export type WatchProvidersRefreshSummary = {
  selected: number;
  refreshed: number;
  failed: number;
};

/**
 * The rows the daily run looks up, in order (FIL-I75-4). «Recién llegó» only notices an arrival
 * when a look finds the new offer, so the titles most likely to arrive go first: premieres (this
 * year or last) and what is popular in Mexico (a platform top 10 or the cartelera), looked at
 * every two days. Then films somebody still has unwatched — where «¿dónde la veo hoy?» matters —
 * and finally the stalest caches. The catalog is shared, so the budget covers distinct titles.
 */
export const selectWatchProvidersRefresh = async (
  limit = WATCH_PROVIDERS_REFRESH_BATCH,
  now = new Date(),
) => {
  const staleBefore = new Date(now.getTime() - WATCH_PROVIDERS_CACHE_TTL_MS);
  const hotStaleBefore = new Date(now.getTime() - WATCH_PROVIDERS_HOT_TTL_MS);
  const unwatchedSomewhere = exists(
    db
      .select({ one: sql`1` })
      .from(titles)
      .where(sql`${titles.catalogId} = ${catalog.id} AND ${titles.watchedAt} IS NULL`),
  );
  const charted = exists(
    db.select({ one: sql`1` }).from(serviceCharts).where(sql`${serviceCharts.catalogId} = ${catalog.id}`),
  );
  const inCinemas = exists(
    db.select({ one: sql`1` }).from(cinemaReleases).where(sql`${cinemaReleases.catalogId} = ${catalog.id}`),
  );
  const hot = or(gte(catalog.year, premiereSinceYear(now)), charted, inCinemas)!;

  return db
    .select({ id: catalog.id, tmdbId: catalog.tmdbId, kind: catalog.kind })
    .from(catalog)
    .where(
      or(
        isNull(catalog.watchProvidersFetchedAt),
        lt(catalog.watchProvidersFetchedAt, staleBefore),
        and(hot, lt(catalog.watchProvidersFetchedAt, hotStaleBefore)),
      ),
    )
    .orderBy(
      sql`CASE WHEN ${hot} THEN 0 WHEN ${unwatchedSomewhere} THEN 1 ELSE 2 END`,
      sql`${catalog.watchProvidersFetchedAt} ASC NULLS FIRST`,
    )
    .limit(limit);
};

/** Refreshes the MX availability caches `selectWatchProvidersRefresh` picks, one lookup per film. */
export const refreshStaleWatchProviders = async (
  limit = WATCH_PROVIDERS_REFRESH_BATCH,
): Promise<WatchProvidersRefreshSummary> => {
  const rows = await selectWatchProvidersRefresh(limit);

  let refreshed = 0;
  let failed = 0;

  await runPool(rows, WATCH_PROVIDERS_REFRESH_CONCURRENCY, async (row) => {
    try {
      await refreshWatchProvidersMx(row.id, row.tmdbId, row.kind);
      refreshed += 1;
    } catch {
      failed += 1;
    }
  });

  return { selected: rows.length, refreshed, failed };
};
