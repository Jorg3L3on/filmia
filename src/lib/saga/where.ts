import { and, eq } from "drizzle-orm";
import { cache } from "react";
import { catalog, db, users } from "@/db";
import { TitleKind } from "@/db/enums";
import { parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";
import { isTmdbConfigured } from "@/lib/tmdb";
import { getWatchProvidersForTitle } from "@/lib/watch-providers-cache";
import { fetchMxWatchProviders } from "@/lib/watch-providers-fetch";
import type { WatchProvidersMxData } from "@/lib/watch-providers";
import { resolveSagaWhere, type SagaPartWhere } from "./where-core";

export { SAGA_WHERE_NONE_LABEL, type SagaPartWhere, type SagaWhereKind } from "./where-core";

/**
 * Where to watch one part of a saga in Mexico (FIL-I77-3). A part in the
 * catalog reads its stored availability (refreshed after the response when
 * stale, like the ficha); a part outside it asks TMDB through the TMDB cache.
 * Each part streams behind its own Suspense, so none of this holds the ficha.
 */

const userPlatforms = cache(async (userId: string) => {
  if (!userId) {
    return [];
  }
  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { streamingPlatforms: true },
  });
  return parseStoredStreamingPlatforms(user?.streamingPlatforms);
});

const partAvailability = async (tmdbId: number): Promise<WatchProvidersMxData | null> => {
  const row = await db.query.catalog.findFirst({
    where: and(eq(catalog.tmdbId, tmdbId), eq(catalog.kind, TitleKind.MOVIE)),
    columns: { id: true, tmdbId: true, kind: true, watchProvidersMx: true, watchProvidersFetchedAt: true },
  });
  if (row) {
    const { data } = await getWatchProvidersForTitle({ ...row, catalogId: row.id });
    return data;
  }
  if (!isTmdbConfigured()) {
    return null;
  }
  return fetchMxWatchProviders(tmdbId, TitleKind.MOVIE);
};

export const getSagaPartWhere = async (userId: string, tmdbId: number): Promise<SagaPartWhere | null> => {
  const [data, platforms] = await Promise.all([partAvailability(tmdbId), userPlatforms(userId)]);
  return resolveSagaWhere(data, platforms);
};
