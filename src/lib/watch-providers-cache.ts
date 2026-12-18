import { eq, sql } from "drizzle-orm";
import { cache } from "react";
import { catalog, db, type TitleKind } from "@/db";
import { scheduleAfterResponse } from "@/lib/after-response";
import { isTmdbConfigured } from "@/lib/tmdb";
import { isRecentPremiere, loadPremiereDate, mayBeRecentPremiere } from "@/lib/watch-providers-arrival";
import { fetchMxWatchProviders } from "@/lib/watch-providers-fetch";
import {
  isWatchProvidersCacheFresh,
  parseStoredWatchProviders,
  type WatchProvidersMxData,
} from "@/lib/watch-providers";

/** A flattened title or a catalog row: availability is cached per film. */
type TitleWatchProviderSource = {
  catalogId: string;
  tmdbId: number | null;
  kind: TitleKind;
  watchProvidersMx: unknown;
  watchProvidersFetchedAt: Date | null;
};

export type WatchProvidersResult = {
  data: WatchProvidersMxData | null;
  fromCache: boolean;
  stale: boolean;
};

export const persistWatchProviders = async (
  catalogId: string,
  data: WatchProvidersMxData,
  options: {
    now?: Date;
    /** TMDB release date (`YYYY-MM-DD`) when the caller looked it up: a first look may stamp a premiere. */
    releaseDate?: string | null;
  } = {},
) => {
  const now = options.now ?? new Date();
  const hasFlatrate = data.flatrate.length > 0;
  const premiere = hasFlatrate && isRecentPremiere(options.releaseDate, now);
  // SET expressions read the row's old values.
  const hadNoFlatrate = sql`(CASE WHEN jsonb_typeof(${catalog.watchProvidersMx} -> 'flatrate') = 'array'
    THEN jsonb_array_length(${catalog.watchProvidersMx} -> 'flatrate') ELSE 0 END) = 0`;
  const revisionStamp = sql`${catalog.watchProvidersFetchedAt} IS NOT NULL AND ${hadNoFlatrate}`;
  const premiereStamp = sql`${catalog.watchProvidersFetchedAt} IS NULL AND ${premiere ? sql`TRUE` : sql`FALSE`}`;
  // A raw Date parameter would reach the column in the server's local time; the ISO string cast
  // keeps the UTC instant the ORM writes everywhere else.
  const stampedAt = sql`${now.toISOString()}::timestamp`;
  await db
    .update(catalog)
    .set({
      watchProvidersMx: data,
      watchProvidersFetchedAt: now,
      // «Acaba de llegar» = a flatrate offer appeared since our previous look (`revision`), or a
      // first look found a premiere of the last four weeks already on a platform (`estreno`,
      // FIL-I84-2). Any other first look is only a baseline (we can't know when it reached the
      // platform), and leaving clears the stamp so a return counts again. The origin is written
      // once, with the stamp.
      availableSince: !hasFlatrate
        ? null
        : sql`CASE
            WHEN ${catalog.availableSince} IS NOT NULL THEN ${catalog.availableSince}
            WHEN ${revisionStamp} THEN ${stampedAt}
            WHEN ${premiereStamp} THEN ${stampedAt}
            ELSE NULL
          END`,
      arrivalOrigin: !hasFlatrate
        ? null
        : sql`CASE
            WHEN ${catalog.availableSince} IS NOT NULL THEN ${catalog.arrivalOrigin}
            WHEN ${revisionStamp} THEN 'revision'
            WHEN ${premiereStamp} THEN 'estreno'
            ELSE NULL
          END`,
    })
    .where(eq(catalog.id, catalogId));
};

/**
 * The release date the premiere rule needs, looked up only when it can matter: a first look
 * (never fetched, never stamped) with a flatrate offer, on a title from this year or the last.
 */
const premiereDateForFirstLook = async (
  catalogId: string,
  tmdbId: number,
  kind: TitleKind,
  data: WatchProvidersMxData,
) => {
  if (data.flatrate.length === 0) {
    return null;
  }
  const [row] = await db
    .select({
      fetchedAt: catalog.watchProvidersFetchedAt,
      availableSince: catalog.availableSince,
      year: catalog.year,
    })
    .from(catalog)
    .where(eq(catalog.id, catalogId));
  if (!row || row.fetchedAt || row.availableSince || !mayBeRecentPremiere(row.year, new Date())) {
    return null;
  }
  return loadPremiereDate(tmdbId, kind);
};

export const refreshWatchProvidersMx = async (
  catalogId: string,
  tmdbId: number,
  kind: TitleKind,
): Promise<WatchProvidersMxData> => {
  const data = await fetchMxWatchProviders(tmdbId, kind);
  const releaseDate = await premiereDateForFirstLook(catalogId, tmdbId, kind, data);
  await persistWatchProviders(catalogId, data, { releaseDate });
  return data;
};

export const getWatchProvidersForTitle = cache(async (
  title: TitleWatchProviderSource,
): Promise<WatchProvidersResult> => {
  const cached = parseStoredWatchProviders(title.watchProvidersMx);
  const fresh = isWatchProvidersCacheFresh(title.watchProvidersFetchedAt);

  if (!title.tmdbId || !isTmdbConfigured()) {
    return { data: cached, fromCache: true, stale: !fresh };
  }

  if (fresh) {
    return { data: cached, fromCache: true, stale: false };
  }

  if (cached) {
    const { catalogId, tmdbId, kind } = title;
    scheduleAfterResponse(async () => {
      try {
        await refreshWatchProvidersMx(catalogId, tmdbId, kind);
      } catch {
        // Keep the stale cache on the current paint.
      }
    });
    return { data: cached, fromCache: true, stale: true };
  }

  try {
    const data = await refreshWatchProvidersMx(title.catalogId, title.tmdbId, title.kind);
    return { data, fromCache: false, stale: false };
  } catch {
    return { data: cached, fromCache: true, stale: true };
  }
});

export const enrichWatchProvidersOnSave = async (
  catalogId: string,
  tmdbId: number,
  kind: TitleKind,
) => {
  if (!isTmdbConfigured()) {
    return;
  }

  try {
    await refreshWatchProvidersMx(catalogId, tmdbId, kind);
  } catch {
    // Keep existing metadata if provider lookup fails.
  }
};
