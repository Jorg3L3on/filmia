import type { TitleKind } from "@/db/enums";
import { getTmdbWatchProviders } from "@/lib/tmdb";
import { parseMxWatchProviders, type WatchProvidersMxData } from "@/lib/watch-providers";

/**
 * Live TMDB lookup of where a title streams in Mexico. Server code only: it goes through
 * `tmdb.ts`, which reads TMDB_API_KEY, so it lives apart from the pure parsers in
 * `watch-providers.ts` that client components use (FIL-54).
 */
export const fetchMxWatchProviders = async (
  tmdbId: number,
  kind: TitleKind,
): Promise<WatchProvidersMxData> => {
  const response = await getTmdbWatchProviders(tmdbId, kind);
  return parseMxWatchProviders(response);
};
