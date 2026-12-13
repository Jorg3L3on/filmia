import { and, desc, eq, gte, isNotNull, lte } from "drizzle-orm";
import { catalog, db, titles, type Platform } from "@/db";
import { arrivalPlatform } from "@/lib/platform-arrivals";
import {
  RECIEN_LLEGO_SCAN_LIMIT,
  RECIEN_LLEGO_WINDOW_DAYS,
  countByPlatform,
  isPremiere,
  orderArrivals,
  type PlatformCount,
  type RecentArrival,
} from "@/lib/recien-llego";

export type RecienLlego = {
  /** Every arrival of the window on the user's platforms, premieres first. */
  arrivals: RecentArrival[];
  /** One chip per platform that got something, with its count. */
  platforms: PlatformCount[];
};

/**
 * «Recién llegó», complete (FIL-IDEA36): catalogued titles whose flatrate MX offer appeared in
 * the last 14 days on one of the user's platforms, minus what the user already watched. No cut:
 * Hoy and `/recien-llego` page it themselves.
 */
export const getRecienLlego = async (
  userId: string,
  platforms: readonly Platform[],
  now = new Date(),
): Promise<RecienLlego> => {
  if (platforms.length === 0) {
    return { arrivals: [], platforms: [] };
  }
  const since = new Date(now.getTime() - RECIEN_LLEGO_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const [rows, watched] = await Promise.all([
    db
      .select({
        catalogId: catalog.id,
        tmdbId: catalog.tmdbId,
        kind: catalog.kind,
        name: catalog.name,
        originalName: catalog.originalName,
        year: catalog.year,
        posterPath: catalog.posterPath,
        backdropPath: catalog.backdropPath,
        overview: catalog.overview,
        imdbRating: catalog.imdbRating,
        availableSince: catalog.availableSince,
        watchProvidersMx: catalog.watchProvidersMx,
      })
      .from(catalog)
      .where(
        and(isNotNull(catalog.availableSince), gte(catalog.availableSince, since), lte(catalog.availableSince, now)),
      )
      .orderBy(desc(catalog.availableSince))
      .limit(RECIEN_LLEGO_SCAN_LIMIT),
    db
      .select({ catalogId: titles.catalogId })
      .from(titles)
      .where(and(eq(titles.userId, userId), isNotNull(titles.watchedAt))),
  ]);
  const seen = new Set(watched.map((row) => row.catalogId));

  const arrivals: RecentArrival[] = [];
  for (const row of rows) {
    if (!row.availableSince || seen.has(row.catalogId)) continue;
    const platform = arrivalPlatform(row.watchProvidersMx, platforms);
    if (!platform) continue;
    arrivals.push({
      catalogId: row.catalogId,
      tmdbId: row.tmdbId,
      kind: row.kind,
      name: row.name,
      originalName: row.originalName,
      year: row.year,
      posterPath: row.posterPath,
      backdropPath: row.backdropPath,
      overview: row.overview,
      imdbRating: row.imdbRating,
      platform,
      availableSince: row.availableSince.toISOString(),
      premiere: isPremiere(row.year, now),
    });
  }
  return { arrivals: orderArrivals(arrivals), platforms: countByPlatform(arrivals, platforms) };
};
