import type { TitleKind } from "@/db/schema";
import { discoverTmdbParams } from "@/lib/tmdb-discover-params";
import { parseMxWatchProviders, type WatchProvidersMxData } from "@/lib/watch-providers";

/**
 * FIL-IDEA42 · the TMDB side of the daily platform crawl. Discover pages and the per-title check
 * are fetched with no cache at all: the crawl compares today with yesterday, so an answer kept 24 h
 * by the metadata cache would hide every arrival.
 */

const TMDB_BASE = "https://api.themoviedb.org/3";

/** TMDB refuses /discover pages past 500 (10 000 results). */
export const TMDB_DISCOVER_MAX_PAGE = 500;

export type CrawlPageQuery = {
  /** TMDB provider ids of one platform, OR-joined. */
  providerIds: readonly number[];
  kind: TitleKind;
  page: number;
};

export type CrawlPage = {
  tmdbIds: number[];
  /** As TMDB reports it; may exceed `TMDB_DISCOVER_MAX_PAGE` (the walk is then cut short). */
  totalPages: number;
};

type ApiUsageHook = { __filmiaRecordApiCall?: (provider: "tmdb") => void };

/** The query string the crawl sends: one platform, Mexico, included in the subscription only. */
export const crawlDiscoverParams = (query: CrawlPageQuery): Record<string, string> =>
  discoverTmdbParams({
    kind: query.kind,
    withWatchProviders: query.providerIds,
    watchRegion: "MX",
    watchMonetizationTypes: "flatrate",
    page: query.page,
  });

export const parseCrawlPage = (payload: unknown): CrawlPage => {
  const data = (payload ?? {}) as { results?: Array<{ id?: unknown }>; total_pages?: unknown };
  const tmdbIds = (data.results ?? []).flatMap((item) =>
    typeof item?.id === "number" && Number.isInteger(item.id) && item.id > 0 ? [item.id] : [],
  );
  const totalPages = typeof data.total_pages === "number" && data.total_pages > 0 ? Math.floor(data.total_pages) : 0;
  return { tmdbIds, totalPages };
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** GET a TMDB path, never cached; waits and retries twice on 429. */
const tmdbGetFresh = async (path: string, params: Record<string, string>, what: string): Promise<unknown> => {
  const apiKey = process.env.TMDB_API_KEY?.trim() ?? "";
  if (!apiKey) {
    throw new Error("TMDB no está configurado.");
  }
  const url = new URL(`${TMDB_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  if (apiKey.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${apiKey}`;
  } else {
    url.searchParams.set("api_key", apiKey);
  }

  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url, { cache: "no-store", headers });
    (globalThis as ApiUsageHook).__filmiaRecordApiCall?.("tmdb");
    if (response.status === 429 && attempt < 2) {
      const retryAfter = Number(response.headers.get("retry-after"));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 10) * 1000 : 1000);
      continue;
    }
    if (!response.ok) {
      throw new Error(`TMDB respondió ${response.status} en ${what}.`);
    }
    return response.json();
  }
};

/** One /discover page from TMDB, never cached. */
export const fetchCrawlPage = async (query: CrawlPageQuery): Promise<CrawlPage> =>
  parseCrawlPage(
    await tmdbGetFresh(
      query.kind === "SERIES" ? "/discover/tv" : "/discover/movie",
      crawlDiscoverParams(query),
      `discover ${query.kind === "SERIES" ? "tv" : "movie"} página ${query.page}`,
    ),
  );

/**
 * Where one title streams in Mexico today, never cached. The crawl confirms every candidate
 * arrival with it, so a discover answer that mixed in rent or buy offers never stamps anything.
 */
export const fetchCrawlProviders = async (tmdbId: number, kind: TitleKind): Promise<WatchProvidersMxData> =>
  parseMxWatchProviders(
    (await tmdbGetFresh(`/${kind === "SERIES" ? "tv" : "movie"}/${tmdbId}/watch/providers`, {}, `watch/providers ${tmdbId}`)) as Parameters<
      typeof parseMxWatchProviders
    >[0],
  );
