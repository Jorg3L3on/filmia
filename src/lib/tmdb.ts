import { unstable_cache } from "next/cache";
import { cache } from "react";
import { TitleKind } from "@/db/enums";
import { collectionIdOf, type TmdbCollectionPayload } from "@/lib/saga";
import { discoverTmdbParams, type TmdbDiscoverOptions } from "@/lib/tmdb-discover-params";
import {
  countRoles,
  directorCandidates,
  DIRECTING_DEPARTMENT,
  hasDirectedWork,
  parseFilmography,
  roleWithWork,
  summarizeFilmography,
  todayIso,
  toPersonHits,
  type DirectorHit,
  type PersonFilmography,
  type PersonHit,
  type PersonRole,
  type TmdbCombinedCredits,
} from "@/lib/person-filmography";
import {
  METADATA_REVALIDATE_SECONDS,
  TMDB_CACHE_TAG,
} from "@/lib/rendering";
import {
  parseTmdbDetails,
  parseTmdbRevenue,
  parseTmdbYear,
  tmdbDetailsAppendToResponse,
  type TmdbDetails,
  type TmdbGenre,
  type TmdbKeyword,
  type TmdbMovieDetailsPayload,
  type TmdbTvDetailsPayload,
} from "@/lib/tmdb-details";
import type { TmdbPerson } from "@/lib/tmdb-people";
import {
  pickTrailer,
  TRAILER_VIDEO_LANGUAGES,
  type TmdbVideosPayload,
  type Trailer,
} from "@/lib/tmdb-trailer";

import {
  isRemoteImage,
  TMDB_UNAVAILABLE_COPY,
  tmdbBackdropUrl,
  tmdbPosterUrl,
  tmdbProfileUrl,
  tmdbProviderLogoUrl,
} from "@/lib/tmdb-images";
import { hasUnreadableNames, withReadableNames } from "@/lib/tmdb-readable";

export { isRemoteImage, TMDB_UNAVAILABLE_COPY, tmdbBackdropUrl, tmdbPosterUrl, tmdbProfileUrl, tmdbProviderLogoUrl };

const TMDB_BASE = "https://api.themoviedb.org/3";

/** The whole call, body included (FIL-117). Long enough for a slow cron; past it TMDB is down, not slow. */
const TMDB_TIMEOUT_MS = 10_000;

/**
 * Admin panel (FIL-I37): `@/lib/api-usage` installs this on the server. Tests and scripts import
 * this file under tsx, so it must not import server-only code itself. Client components never
 * import it (it reads TMDB_API_KEY): they use `@/lib/tmdb-images` (FIL-54, client-boundary.test).
 */
type ApiUsageHook = { __filmiaRecordApiCall?: (provider: "tmdb") => void };

const getTmdbApiKey = () => process.env.TMDB_API_KEY?.trim() ?? "";

export const isTmdbConfigured = () => Boolean(getTmdbApiKey());

export type TmdbSearchResult = {
  tmdbId: number;
  name: string;
  originalName: string | null;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  overview: string | null;
};

export type TmdbCatalogResult = TmdbSearchResult & {
  kind: TitleKind;
};

type TmdbExternalIds = {
  imdb_id: string | null;
};

export type TmdbErrorCode = "missing_key" | "rate_limit" | "network" | "http";

export class TmdbRequestError extends Error {
  readonly code: TmdbErrorCode;
  readonly status: number | null;
  /** Seconds from TMDB's `Retry-After` on a 429, when the header was present. */
  readonly retryAfterSeconds: number | null;

  constructor(
    code: TmdbErrorCode,
    message: string,
    status: number | null = null,
    retryAfterSeconds: number | null = null,
  ) {
    super(message);
    this.name = "TmdbRequestError";
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** `Retry-After` is either delta-seconds or an HTTP date. */
export const parseRetryAfterSeconds = (header: string | null, nowMs = Date.now()) => {
  const trimmed = header?.trim();
  if (!trimmed) {
    return null;
  }

  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds;
  }

  const when = Date.parse(trimmed);
  if (Number.isNaN(when)) {
    return null;
  }

  return Math.max(0, Math.ceil((when - nowMs) / 1000));
};

const INFRA_LEAK = /TMDB_API_KEY|\.env\b|api[_-]?key/i;

const hideInfraDump = (message: string) =>
  INFRA_LEAK.test(message) ? TMDB_UNAVAILABLE_COPY : message;

/** TMDB answered that there is nothing with that id: asking again changes nothing (FIL-149). */
export const isMissingInTmdb = (error: unknown) => error instanceof TmdbRequestError && error.status === 404;

export const tmdbErrorMessage = (error: unknown) => {
  if (error instanceof TmdbRequestError) {
    if (
      error.code === "missing_key" ||
      error.status === 401 ||
      error.status === 403
    ) {
      return TMDB_UNAVAILABLE_COPY;
    }
    if (error.code === "http") {
      return "No se pudo completar la búsqueda. Inténtalo de nuevo.";
    }
    return hideInfraDump(error.message);
  }

  if (error instanceof TypeError) {
    return "No se pudo conectar con TMDB. Revisa tu red.";
  }

  if (error instanceof Error && error.message.trim()) {
    return hideInfraDump(error.message);
  }

  return "No se pudo completar la petición a TMDB.";
};

const isTmdbAccessToken = (apiKey: string) => apiKey.startsWith("eyJ");

const TMDB_LANGUAGE = "es-MX";
const OVERVIEW_FALLBACK_LANGUAGES = ["es-ES", "en-US"] as const;

const tmdbSearch = (path: string, params: Record<string, string>) => {
  const url = new URL(`${TMDB_BASE}${path}`);
  url.searchParams.set("language", TMDB_LANGUAGE);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.search;
};

const tmdbFetch = async <T>(path: string, params: Record<string, string> = {}) => {
  const apiKey = getTmdbApiKey();
  if (!apiKey) {
    throw new TmdbRequestError(
      "missing_key",
      "Falta TMDB_API_KEY. Agrégala en el entorno para buscar títulos.",
    );
  }

  const search = tmdbSearch(path, params);

  try {
    return (await loadCachedTmdbJson(path, search)) as T;
  } catch (error) {
    if (error instanceof TmdbRequestError) {
      throw error;
    }
    // Outside a Next request scope (scripts, cron workers) unstable_cache has no
    // incremental cache: fall through to the plain fetch instead of failing.
    try {
      return (await fetchTmdbJson(path, search)) as T;
    } catch (direct) {
      if (direct instanceof TmdbRequestError) {
        throw direct;
      }
      throw new TmdbRequestError(
        "network",
        "No se pudo conectar con TMDB. Revisa tu red.",
      );
    }
  }
};

/**
 * `tmdbFetch`, with the names TMDB only has in another script taken from the same request in
 * English (FIL-152). One more call only when there is such a name; if it fails, they stay as they were.
 */
const tmdbFetchReadable = async <T extends object>(path: string, params: Record<string, string> = {}): Promise<T> => {
  const data = await tmdbFetch<T>(path, params);
  if (!hasUnreadableNames(data)) {
    return data;
  }
  const english = await tmdbFetch<T>(path, { ...params, language: "en-US" }).catch(() => null);
  return english ? withReadableNames(data, english) : data;
};

/**
 * One network call. `cache` joins equal calls of the same render: Next does it for a plain
 * fetch, but not for one with an abort signal (FIL-117).
 */
const requestTmdbJson = cache(async (path: string, search: string, store: boolean): Promise<unknown> => {
  const apiKey = getTmdbApiKey();
  if (!apiKey) {
    throw new TmdbRequestError(
      "missing_key",
      "Falta TMDB_API_KEY. Agrégala en el entorno para buscar títulos.",
    );
  }

  const url = new URL(`${TMDB_BASE}${path}${search}`);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (isTmdbAccessToken(apiKey)) {
    headers.Authorization = `Bearer ${apiKey}`;
  } else {
    url.searchParams.set("api_key", apiKey);
  }

  const signal = AbortSignal.timeout(TMDB_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      ...(store
        ? { next: { revalidate: METADATA_REVALIDATE_SECONDS, tags: [TMDB_CACHE_TAG] } }
        : { cache: "no-store" as const }),
      headers,
      signal,
    });
  } catch {
    throw new TmdbRequestError(
      "network",
      "No se pudo conectar con TMDB. Revisa tu red.",
    );
  }

  (globalThis as ApiUsageHook).__filmiaRecordApiCall?.("tmdb");

  if (response.status === 429) {
    throw new TmdbRequestError(
      "rate_limit",
      "TMDB está limitando las peticiones. Espera un momento e inténtalo de nuevo.",
      429,
      parseRetryAfterSeconds(response.headers.get("retry-after")),
    );
  }

  if (!response.ok) {
    throw new TmdbRequestError(
      "http",
      `TMDB respondió ${response.status}.`,
      response.status,
    );
  }

  try {
    return (await response.json()) as unknown;
  } catch (error) {
    if (signal.aborted) {
      // A TmdbRequestError, so tmdbFetch does not wait a second time.
      throw new TmdbRequestError(
        "network",
        "No se pudo conectar con TMDB. Revisa tu red.",
      );
    }
    throw error;
  }
});

/**
 * `store: false` skips Next's fetch cache: for payloads we trim before caching
 * (getTmdbDetails), the raw response must not be stored on its own.
 */
const fetchTmdbJson = (path: string, search: string, { store = true }: { store?: boolean } = {}) =>
  requestTmdbJson(path, search, store);

const loadCachedTmdbJson = unstable_cache(fetchTmdbJson, ["tmdb-json"], {
  revalidate: METADATA_REVALIDATE_SECONDS,
  tags: [TMDB_CACHE_TAG],
});

const listedText = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

/**
 * One TMDB search row (movie or series). Both strings travel with the hit:
 * the es-MX title and `original_title` / `original_name`. Search does not
 * call `/alternative_titles`; that list is only on the details request.
 */
export const tmdbListedTitle = (input: {
  id: number;
  name: string | null | undefined;
  originalName: string | null | undefined;
  date?: string | null;
  posterPath?: string | null;
  backdropPath?: string | null;
  overview?: string | null;
}): TmdbSearchResult | null => {
  const name = input.name?.trim() ?? "";
  if (!name) {
    return null;
  }
  return {
    tmdbId: input.id,
    name,
    originalName: listedText(input.originalName),
    year: parseTmdbYear(input.date),
    posterPath: input.posterPath ?? null,
    backdropPath: input.backdropPath ?? null,
    overview: input.overview ?? null,
  };
};

export const searchTmdb = async (
  query: string,
  kind: TitleKind,
  year?: number | null,
): Promise<TmdbSearchResult[]> => {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  const endpoint = kind === "SERIES" ? "/search/tv" : "/search/movie";
  const params: Record<string, string> = { query: trimmed };
  if (year) {
    params.year = String(year);
  }

  type MovieResult = {
    id: number;
    title: string;
    original_title?: string;
    release_date?: string;
    poster_path?: string | null;
    backdrop_path?: string | null;
    overview?: string;
  };

  type TvResult = {
    id: number;
    name: string;
    original_name?: string;
    first_air_date?: string;
    poster_path?: string | null;
    backdrop_path?: string | null;
    overview?: string;
  };

  const data = await tmdbFetchReadable<{ results: Array<MovieResult | TvResult> }>(
    endpoint,
    params,
  );

  return data.results.slice(0, 8).flatMap((item) => {
    const hit =
      "title" in item
        ? tmdbListedTitle({
            id: item.id,
            name: item.title,
            originalName: item.original_title,
            date: item.release_date,
            posterPath: item.poster_path,
            backdropPath: item.backdrop_path,
            overview: item.overview,
          })
        : tmdbListedTitle({
            id: item.id,
            name: item.name,
            originalName: item.original_name,
            date: item.first_air_date,
            posterPath: item.poster_path,
            backdropPath: item.backdrop_path,
            overview: item.overview,
          });
    return hit ? [hit] : [];
  });
};

/** One page of `/search/multi`: the titles on it, how many pages TMDB has, and its whole count (people included). */
export type TmdbMultiPage = {
  results: TmdbCatalogResult[];
  page: number;
  totalPages: number;
  /** TMDB's `total_results`: titles and people together. */
  totalResults: number;
  /** People on this page (so the caller can take them off the count). */
  people: number;
};

export const searchTmdbMultiPage = async (query: string, page = 1): Promise<TmdbMultiPage> => {
  const trimmed = query.trim();
  if (!trimmed) {
    return { results: [], page: 1, totalPages: 0, totalResults: 0, people: 0 };
  }

  type MultiResult = {
    id: number;
    media_type?: string;
    title?: string;
    name?: string;
    original_title?: string;
    original_name?: string;
    release_date?: string;
    first_air_date?: string;
    poster_path?: string | null;
    backdrop_path?: string | null;
    overview?: string;
  };

  const data = await tmdbFetchReadable<{
    results: MultiResult[];
    page?: number;
    total_pages?: number;
    total_results?: number;
  }>("/search/multi", page > 1 ? { query: trimmed, page: String(page) } : { query: trimmed });

  const results: TmdbCatalogResult[] = [];
  let people = 0;

  for (const item of data.results) {
    if (item.media_type === "movie" || item.media_type === "tv") {
      const kind = item.media_type === "movie" ? "MOVIE" : "SERIES";
      const hit = tmdbListedTitle({
        id: item.id,
        name: kind === "MOVIE" ? item.title : item.name,
        originalName: kind === "MOVIE" ? item.original_title : item.original_name,
        date: kind === "MOVIE" ? item.release_date : item.first_air_date,
        posterPath: item.poster_path,
        backdropPath: item.backdrop_path,
        overview: item.overview,
      });
      if (hit) {
        results.push({ ...hit, kind });
      }
      continue;
    }

    if (item.media_type === "person") {
      people += 1;
    }
  }

  return {
    results,
    page: data.page ?? page,
    totalPages: data.total_pages ?? 1,
    totalResults: data.total_results ?? results.length,
    people,
  };
};

/** The first page of titles (FIL-I22-4 pages through `searchTmdbMultiPage`). */
export const searchTmdbMulti = async (query: string): Promise<TmdbCatalogResult[]> =>
  (await searchTmdbMultiPage(query)).results;

export { TMDB_TV_TYPE, discoverTmdbParams, type TmdbDiscoverOptions, type TmdbDiscoverSort } from "@/lib/tmdb-discover-params";

export type TmdbDiscoverResult = TmdbCatalogResult & {
  voteAverage: number | null;
  voteCount: number;
  popularity: number;
  /** TMDB genre ids straight from the list payload: a taste signal with no extra call. */
  genreIds: number[];
  /** ISO 639-1, for «Nunca me muestres» before anything is stored (FIL-I64-4). */
  originalLanguage?: string | null;
};

type TmdbDiscoverItem = {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  genre_ids?: number[];
  original_language?: string;
};

const toDiscoverResult = (
  item: TmdbDiscoverItem,
  kind: TitleKind,
): TmdbDiscoverResult | null => {
  const name = (kind === "SERIES" ? item.name : item.title)?.trim() ?? "";
  if (!name) {
    return null;
  }
  return {
    tmdbId: item.id,
    name,
    originalName: (kind === "SERIES" ? item.original_name : item.original_title) ?? null,
    year: parseTmdbYear(kind === "SERIES" ? item.first_air_date : item.release_date),
    posterPath: item.poster_path ?? null,
    backdropPath: item.backdrop_path ?? null,
    overview: item.overview ?? null,
    kind,
    voteAverage: typeof item.vote_average === "number" && item.vote_average > 0 ? item.vote_average : null,
    voteCount: item.vote_count ?? 0,
    popularity: item.popularity ?? 0,
    genreIds: Array.isArray(item.genre_ids) ? item.genre_ids.filter(Number.isInteger) : [],
    originalLanguage: typeof item.original_language === "string" ? item.original_language : null,
  };
};

/**
 * TMDB /discover — popular releases of a year, or what streams flatrate on given providers.
 * Goes through `tmdbFetch`, so results share the 24 h metadata cache.
 */
export const discoverTmdb = async (
  options: TmdbDiscoverOptions = {},
): Promise<TmdbDiscoverResult[]> => {
  const kind: TitleKind = options.kind ?? "MOVIE";
  const params = discoverTmdbParams(options);

  const data = await tmdbFetchReadable<{ results?: TmdbDiscoverItem[] }>(
    kind === "SERIES" ? "/discover/tv" : "/discover/movie",
    params,
  );

  return (data.results ?? []).flatMap((item) => {
    const result = toDiscoverResult(item, kind);
    return result ? [result] : [];
  });
};

/** A title search hit with its English (en-US) name: Netflix's Top 10 file is in English (FIL-I47-2). */
export type TmdbEnglishHit = {
  tmdbId: number;
  kind: TitleKind;
  enName: string;
  originalName: string | null;
  year: number | null;
  posterPath: string | null;
  popularity: number;
};

/**
 * `/search/movie` or `/search/tv`, first page; `enName` is the name in `language` (en-US for the
 * Netflix file, es-MX for Netflix Mexico's Spanish names, FIL-63).
 */
export const searchTmdbTitles = async (
  query: string,
  kind: TitleKind,
  language: "en-US" | "es-MX" = "en-US",
): Promise<TmdbEnglishHit[]> => {
  const path = kind === "SERIES" ? "/search/tv" : "/search/movie";
  const data = (await fetchTmdbJson(path, tmdbSearch(path, { query, language, include_adult: "false" }), {
    store: false,
  })) as { results?: TmdbDiscoverItem[] };
  return (data.results ?? []).flatMap((item) => {
    const enName = (kind === "SERIES" ? item.name : item.title)?.trim() ?? "";
    if (!enName) return [];
    return [
      {
        tmdbId: item.id,
        kind,
        enName,
        originalName: (kind === "SERIES" ? item.original_name : item.original_title) ?? null,
        year: parseTmdbYear(kind === "SERIES" ? item.first_air_date : item.release_date),
        posterPath: item.poster_path ?? null,
        popularity: item.popularity ?? 0,
      },
    ];
  });
};

/** `/search/movie` or `/search/tv` in en-US, first page. */
export const searchTmdbTitlesEn = (query: string, kind: TitleKind) => searchTmdbTitles(query, kind, "en-US");

export type TmdbRelatedKind = "recommendations" | "similar";

/**
 * TMDB `/{movie|tv}/{id}/recommendations` (what TMDB users pair with it) or
 * `/similar` (metadata match). Same result shape as `discoverTmdb`; goes through
 * `tmdbFetch`, so it shares the metadata cache. Never throws for a missing seed:
 * an unknown id is an empty list.
 */
export const getTmdbRelated = async (
  tmdbId: number,
  kind: TitleKind,
  relation: TmdbRelatedKind,
  page = 1,
): Promise<TmdbDiscoverResult[]> => {
  const segment = kind === "SERIES" ? "tv" : "movie";
  try {
    const data = await tmdbFetchReadable<{ results?: TmdbDiscoverItem[] }>(
      `/${segment}/${tmdbId}/${relation}`,
      { page: String(page) },
    );
    return (data.results ?? []).flatMap((item) => {
      const result = toDiscoverResult(item, kind);
      return result ? [result] : [];
    });
  } catch (error) {
    if (error instanceof TmdbRequestError && error.status === 404) {
      return [];
    }
    throw error;
  }
};

export const getTmdbExternalIds = async (
  tmdbId: number,
  kind: TitleKind,
): Promise<string | null> => {
  const segment = kind === "SERIES" ? "tv" : "movie";
  const data = await tmdbFetch<TmdbExternalIds>(`/${segment}/${tmdbId}/external_ids`);
  return data.imdb_id ?? null;
};

/** The ficha's trailer (FIL-I15-1); null without TMDB, on errors or when there is none. */
export const getTmdbTrailer = cache(async (tmdbId: number, kind: TitleKind): Promise<Trailer | null> => {
  if (!isTmdbConfigured()) {
    return null;
  }
  const segment = kind === "SERIES" ? "tv" : "movie";
  try {
    return pickTrailer(
      await tmdbFetch<TmdbVideosPayload>(`/${segment}/${tmdbId}/videos`, {
        include_video_language: TRAILER_VIDEO_LANGUAGES,
      }),
    );
  } catch {
    return null;
  }
});

type TmdbWatchProvidersResponse = {
  id: number;
  results?: Record<
    string,
    {
      link?: string;
      flatrate?: Array<{
        provider_id: number;
        provider_name: string;
        logo_path?: string | null;
        display_priority?: number;
      }>;
      rent?: Array<{
        provider_id: number;
        provider_name: string;
        logo_path?: string | null;
        display_priority?: number;
      }>;
      buy?: Array<{
        provider_id: number;
        provider_name: string;
        logo_path?: string | null;
        display_priority?: number;
      }>;
    }
  >;
};

export const getTmdbWatchProviders = async (tmdbId: number, kind: TitleKind) => {
  const segment = kind === "SERIES" ? "tv" : "movie";
  return tmdbFetch<TmdbWatchProvidersResponse>(`/${segment}/${tmdbId}/watch/providers`);
};

export type TmdbTitleExtras = {
  overview: string | null;
  runtimeMinutes: number | null;
  backdropPath: string | null;
  posterPath: string | null;
  genres: TmdbGenre[];
  keywords?: TmdbKeyword[];
  people?: TmdbPerson[];
  originalLanguage?: string | null;
};

const overviewWithFallback = async (
  segment: "movie" | "tv",
  tmdbId: number,
  overview: string | null,
) => {
  if (overview) {
    return overview;
  }

  for (const language of OVERVIEW_FALLBACK_LANGUAGES) {
    const data = await tmdbFetch<{ overview?: string }>(`/${segment}/${tmdbId}`, {
      language,
    });
    const fallback = data.overview?.trim() || null;
    if (fallback) {
      return fallback;
    }
  }

  return null;
};

export {
  parseTmdbPeople,
  type TmdbCreditsPayload,
  type TmdbPerson,
  type TmdbPersonRole,
} from "@/lib/tmdb-people";
export {
  parseTmdbGenres,
  parseTmdbKeywords,
  type TmdbDetails,
  type TmdbGenre,
  type TmdbKeyword,
} from "@/lib/tmdb-details";

// One call: details + keywords + credits (Esta noche taste vector). The cache
// holds the parsed result, not TMDB's payload: `aggregate_credits` of a long
// series runs to megabytes (over Vercel's 2 MB entry limit) and we keep eight
// people (FIL-20).
const fetchTmdbDetails = async (
  tmdbId: number,
  segment: "movie" | "tv",
): Promise<TmdbDetails> => {
  const path = `/${segment}/${tmdbId}`;
  const data = (await fetchTmdbJson(
    path,
    tmdbSearch(path, {
      append_to_response: tmdbDetailsAppendToResponse(segment),
    }),
    { store: false },
  )) as TmdbMovieDetailsPayload | TmdbTvDetailsPayload;
  const readable = hasUnreadableNames(data)
    ? withReadableNames(
        data,
        (await fetchTmdbJson(path, tmdbSearch(path, { language: "en-US" }), { store: false }).catch(() => data)) as object,
      )
    : data;
  const details = parseTmdbDetails(readable);
  return {
    ...details,
    overview: await overviewWithFallback(segment, details.tmdbId, details.overview),
  };
};

// v2: series runtime falls back to the last / next episode aired (FIL-I24-7).
// v3: people carry the composer (FIL-I26-4).
// v4: Mexican-facing name, original title, and extra search strings (FIL-I48-1).
// v5: movie box office (FIL-I70-1).
const loadCachedTmdbDetails = unstable_cache(fetchTmdbDetails, ["tmdb-details", "v5"], {
  revalidate: METADATA_REVALIDATE_SECONDS,
  tags: [TMDB_CACHE_TAG],
});

export const getTmdbDetails = async (tmdbId: number, kind: TitleKind): Promise<TmdbDetails> => {
  const segment = kind === "SERIES" ? "tv" : "movie";
  try {
    return await loadCachedTmdbDetails(tmdbId, segment);
  } catch (error) {
    if (error instanceof TmdbRequestError) {
      throw error;
    }
    // Outside a Next request scope (scripts, cron workers): no incremental cache.
    return fetchTmdbDetails(tmdbId, segment);
  }
};

export const getTmdbTitleExtras = cache(async (
  tmdbId: number,
  kind: TitleKind,
): Promise<TmdbTitleExtras | null> => {
  if (!isTmdbConfigured()) {
    return null;
  }

  try {
    const details = await getTmdbDetails(tmdbId, kind);

    return {
      overview: details.overview,
      runtimeMinutes: details.runtimeMinutes,
      backdropPath: details.backdropPath,
      posterPath: details.posterPath,
      genres: details.genres,
      keywords: details.keywords,
      people: details.people,
      originalLanguage: details.originalLanguage,
    };
  } catch {
    return null;
  }
});

// ---------------------------------------------------------------------------
// People (FIL-I3-5): Buscar's «Persona» filter, the «Ver filmografía» suggestion
// and the person view (/buscar?persona=<id>&rol=…). Parsing lives in
// person-filmography.ts; this block only fetches (same 24 h cache).
// ---------------------------------------------------------------------------

type TmdbPersonHit = {
  id: number;
  media_type?: string;
  name?: string;
  known_for_department?: string;
  profile_path?: string | null;
  popularity?: number;
};

/** People known for Directing, plus those in `alsoDirect` (FIL-130), in TMDB's order. */
const toDirectorHits = (people: readonly TmdbPersonHit[], alsoDirect: ReadonlySet<number> = new Set()): DirectorHit[] =>
  people.flatMap((person) =>
    (person.known_for_department === DIRECTING_DEPARTMENT || alsoDirect.has(person.id)) && person.name?.trim()
      ? [
          {
            id: person.id,
            name: person.name.trim(),
            profilePath: person.profile_path ?? null,
            popularity: person.popularity ?? 0,
          },
        ]
      : [],
  );

/**
 * The directors among the people of a search. TMDB's «known for» is one department per person,
 * so an actor who directs (Clint Eastwood, Greta Gerwig) is looked up by credits when the typed
 * words name them: the same `combined_credits` the person view reads, cached 24 h. A lookup that
 * fails keeps the person: the person view says what went wrong, instead of «no such director».
 */
const directorsAmong = async (people: readonly TmdbPersonHit[], query: string): Promise<DirectorHit[]> => {
  const candidates = directorCandidates(people, query);
  if (candidates.length === 0) {
    return toDirectorHits(people);
  }
  const today = todayIso();
  const checked = await Promise.allSettled(
    candidates.map(async (person) =>
      hasDirectedWork(
        await tmdbFetch<TmdbCombinedCredits>(`/person/${person.id}/combined_credits`),
        person.name?.trim() ?? "",
        today,
      ),
    ),
  );
  const alsoDirect = new Set(
    candidates.flatMap((person, index) => {
      const answer = checked[index];
      return answer?.status === "rejected" || answer?.value ? [person.id] : [];
    }),
  );
  return toDirectorHits(people, alsoDirect);
};

/** Directors among the people of `/search/multi` (same request as searchTmdbMulti, cached). */
export const searchTmdbMultiDirectors = async (query: string): Promise<DirectorHit[]> => {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }
  const data = await tmdbFetchReadable<{ results: TmdbPersonHit[] }>("/search/multi", { query: trimmed });
  return directorsAmong(
    data.results.filter((item) => item.media_type === "person"),
    trimmed,
  );
};

/** Buscar's «Persona» filter (FIL-131): `/search/person`, whatever each one is known for. */
export const searchTmdbPeople = async (query: string): Promise<PersonHit[]> => {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }
  const data = await tmdbFetchReadable<{ results: TmdbPersonHit[] }>("/search/person", { query: trimmed });
  return toPersonHits(data.results);
};

/** Just the photo; shares the cached `/person/:id` response with the filmography. */
export const getTmdbPersonProfilePath = async (personId: number): Promise<string | null> => {
  const person = await tmdbFetch<{ profile_path?: string | null }>(`/person/${personId}`);
  return person.profile_path ?? null;
};

/**
 * TMDB's gender of a person (0 unknown, 1 woman, 2 man, 3 non-binary), from the same cached
 * `/person/:id`: «Personas que viste» says Actor or Actriz (FIL-I81-3).
 */
export const getTmdbPersonGender = async (personId: number): Promise<number | null> => {
  const person = await tmdbFetch<{ gender?: number | null }>(`/person/${personId}`);
  return typeof person.gender === "number" ? person.gender : null;
};

/**
 * One filmography per person and role. A role with nothing in it gives way to the one with the
 * most work (FIL-131): the answer's `role` says which one it is.
 */
export const getTmdbPersonFilmography = async (
  personId: number,
  role: PersonRole,
): Promise<PersonFilmography> => {
  const [person, credits] = await Promise.all([
    tmdbFetchReadable<{
      id: number;
      name?: string;
      profile_path?: string | null;
      known_for_department?: string;
      imdb_id?: string | null;
      birthday?: string | null;
      deathday?: string | null;
      place_of_birth?: string | null;
    }>(`/person/${personId}`),
    tmdbFetchReadable<TmdbCombinedCredits>(`/person/${personId}/combined_credits`),
  ]);
  const name = person.name?.trim() || "";
  const isoDate = (value: string | null | undefined) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
  const today = todayIso();
  const roles = countRoles(credits, name, today);
  const asked = parseFilmography(credits, role, name);
  const shown = asked.length > 0 ? role : roleWithWork(role, roles);
  return summarizeFilmography(
    {
      id: person.id,
      name,
      profilePath: person.profile_path ?? null,
      department: person.known_for_department ?? null,
      imdbId: person.imdb_id?.trim() || null,
      birthday: isoDate(person.birthday),
      deathday: isoDate(person.deathday),
      placeOfBirth: person.place_of_birth?.trim() || null,
    },
    shown,
    shown === role ? asked : parseFilmography(credits, shown, name),
    { today, roles },
  );
};

/**
 * A movie by its IMDb id (FIL-I43: the films of a person's Óscar), es-MX title and poster. Same
 * 24 h cache as the rest; null when TMDB has no movie for it.
 */
export const findTmdbMovieByImdbId = async (
  imdbId: string,
): Promise<{ tmdbId: number; title: string | null; posterPath: string | null } | null> => {
  if (!/^tt\d+$/.test(imdbId)) {
    return null;
  }
  const data = await tmdbFetch<{
    movie_results?: { id: number; title?: string | null; poster_path?: string | null }[];
  }>(`/find/${imdbId}`, { external_source: "imdb_id" });
  const movie = data.movie_results?.[0];
  return movie ? { tmdbId: movie.id, title: movie.title?.trim() || null, posterPath: movie.poster_path ?? null } : null;
};

/**
 * A film or a series by its IMDb id (FIL-I51: the nominees of a quiniela): es-MX title and poster.
 * `kind` says where to look first; a nominee written by hand with the wrong kind still resolves.
 * Same 24 h cache as the rest; null when TMDB has neither.
 */
export const findTmdbWorkByImdbId = async (
  imdbId: string,
  kind: "movie" | "tv",
): Promise<{ kind: "movie" | "tv"; tmdbId: number; title: string | null; posterPath: string | null } | null> => {
  if (!/^tt\d+$/.test(imdbId)) {
    return null;
  }
  const data = await tmdbFetch<{
    movie_results?: { id: number; title?: string | null; poster_path?: string | null }[];
    tv_results?: { id: number; name?: string | null; poster_path?: string | null }[];
  }>(`/find/${imdbId}`, { external_source: "imdb_id" });
  const movie = data.movie_results?.[0];
  const tv = data.tv_results?.[0];
  const asMovie = movie ? { kind: "movie" as const, tmdbId: movie.id, title: movie.title?.trim() || null, posterPath: movie.poster_path ?? null } : null;
  const asTv = tv ? { kind: "tv" as const, tmdbId: tv.id, title: tv.name?.trim() || null, posterPath: tv.poster_path ?? null } : null;
  return kind === "tv" ? (asTv ?? asMovie) : (asMovie ?? asTv);
};

// ---------------------------------------------------------------------------
// A person's credits, raw (Universo's «N»). Same 24 h cache as the rest of the metadata.
// ---------------------------------------------------------------------------

/** `/person/:id` + `combined_credits`, the same cached responses the filmography reads. */
export const getTmdbPersonCredits = async (personId: number) => {
  const [person, credits] = await Promise.all([
    tmdbFetchReadable<{ id: number; name?: string; profile_path?: string | null }>(`/person/${personId}`),
    tmdbFetchReadable<TmdbCombinedCredits>(`/person/${personId}/combined_credits`),
  ]);
  return {
    person: { id: person.id, name: person.name?.trim() || "", profilePath: person.profile_path ?? null },
    credits,
  };
};

// ---------------------------------------------------------------------------
// Cine (FIL-I17): MX theatrical lists for the daily cron. Fetched fresh (no
// 24 h cache): the point is today's cartelera. Nothing on a page calls these.
// ---------------------------------------------------------------------------

type TmdbMoviePage = { results?: { id: number }[]; total_pages?: number };

const fetchMovieIdPages = async (path: string, params: Record<string, string>, maxPages: number) => {
  const ids: number[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const data = (await fetchTmdbJson(path, tmdbSearch(path, { ...params, page: String(page) }), {
      store: false,
    })) as TmdbMoviePage;
    for (const item of data.results ?? []) {
      if (Number.isInteger(item.id)) {
        ids.push(item.id);
      }
    }
    if (!data.total_pages || page >= data.total_pages) {
      break;
    }
  }
  return ids;
};

/** `/movie/now_playing` for a region, every page up to `maxPages`. */
export const getTmdbNowPlayingIds = (region = "MX", maxPages = 8) =>
  fetchMovieIdPages("/movie/now_playing", { region }, maxPages);

/** `/discover/movie` by regional release date and release types (`2|3`), soonest first. */
export const discoverTmdbReleaseIds = (
  options: { region?: string; from: string; to: string; types: string; maxPages?: number },
) =>
  fetchMovieIdPages(
    "/discover/movie",
    {
      region: options.region ?? "MX",
      "release_date.gte": options.from,
      "release_date.lte": options.to,
      with_release_type: options.types,
      sort_by: "primary_release_date.asc",
      include_adult: "false",
    },
    options.maxPages ?? 6,
  );

export type TmdbMovieReleaseInfo = {
  tmdbId: number;
  name: string;
  originalName: string | null;
  year: number | null;
  posterPath: string | null;
  popularity: number;
  originalLanguage: string | null;
  productionCountries: string[];
  releaseDate: string | null;
  runtimeMinutes: number | null;
  releaseDates: Record<
    string,
    { type: number; release_date: string; note?: string; iso_639_1?: string; certification?: string }[]
  >;
};

type TmdbMovieReleasePayload = {
  id: number;
  title?: string;
  original_title?: string;
  release_date?: string;
  poster_path?: string | null;
  popularity?: number;
  runtime?: number | null;
  original_language?: string;
  production_countries?: { iso_3166_1: string }[];
  release_dates?: {
    results?: {
      iso_3166_1: string;
      release_dates: { type: number; release_date: string; note?: string; iso_639_1?: string; certification?: string }[];
    }[];
  };
};

/** A movie's worldwide box office in USD (FIL-I70-1): null when TMDB does not know or the id is unknown. */
export const getTmdbMovieRevenue = async (tmdbId: number): Promise<number | null> => {
  const path = `/movie/${tmdbId}`;
  try {
    const data = (await fetchTmdbJson(path, tmdbSearch(path, {}), { store: false })) as { revenue?: number | null };
    return parseTmdbRevenue(data.revenue);
  } catch (error) {
    if (error instanceof TmdbRequestError && error.status === 404) {
      return null;
    }
    throw error;
  }
};

/** A movie's production budget in USD (FIL-I72-2): null when TMDB does not know or the id is unknown. */
export const getTmdbMovieBudget = async (tmdbId: number): Promise<number | null> => {
  const path = `/movie/${tmdbId}`;
  try {
    const data = (await fetchTmdbJson(path, tmdbSearch(path, {}), { store: false })) as { budget?: number | null };
    return parseTmdbRevenue(data.budget);
  } catch (error) {
    if (error instanceof TmdbRequestError && error.status === 404) {
      return null;
    }
    throw error;
  }
};

/** The movie's title in `language` (en-US for a readable name, FIL-I23-6); null when TMDB has none. */
export const getTmdbMovieTitle = async (tmdbId: number, language: "en-US"): Promise<string | null> => {
  const path = `/movie/${tmdbId}`;
  const data = (await fetchTmdbJson(path, tmdbSearch(path, { language }), { store: false })) as { title?: string };
  return data.title?.trim() || null;
};

/** One call: details + every country's release dates. Null for an unknown id. */
export const getTmdbMovieReleaseInfo = async (tmdbId: number): Promise<TmdbMovieReleaseInfo | null> => {
  const path = `/movie/${tmdbId}`;
  let data: TmdbMovieReleasePayload;
  try {
    data = (await fetchTmdbJson(path, tmdbSearch(path, { append_to_response: "release_dates" }), {
      store: false,
    })) as TmdbMovieReleasePayload;
  } catch (error) {
    if (error instanceof TmdbRequestError && error.status === 404) {
      return null;
    }
    throw error;
  }
  const name = data.title?.trim() ?? "";
  if (!name) {
    return null;
  }
  return {
    tmdbId: data.id,
    name,
    originalName: data.original_title?.trim() || null,
    year: parseTmdbYear(data.release_date),
    posterPath: data.poster_path ?? null,
    popularity: data.popularity ?? 0,
    originalLanguage: data.original_language ?? null,
    productionCountries: (data.production_countries ?? []).map((country) => country.iso_3166_1),
    releaseDate: data.release_date || null,
    runtimeMinutes: data.runtime || null,
    releaseDates: Object.fromEntries(
      (data.release_dates?.results ?? []).map((entry) => [entry.iso_3166_1, entry.release_dates ?? []]),
    ),
  };
};

/**
 * La saga (FIL-I77): the movie's official TMDB collection, or null when it
 * belongs to none. Two small calls, both in the TMDB cache (unstable_cache),
 * so a ficha costs them once per revalidation window, not once per visit.
 */
export const getTmdbMovieCollection = async (tmdbId: number): Promise<TmdbCollectionPayload | null> => {
  const movie = await tmdbFetch<Pick<TmdbMovieDetailsPayload, "belongs_to_collection">>(`/movie/${tmdbId}`);
  const collectionId = collectionIdOf(movie.belongs_to_collection);
  return collectionId ? tmdbFetchReadable<TmdbCollectionPayload>(`/collection/${collectionId}`) : null;
};
