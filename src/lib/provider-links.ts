import type { Platform, TitleKind } from "@/db";
import { isAddOnChannel, matchWatchProviderPlatform } from "@/lib/streaming-platforms";
import type { WatchProviderOffer } from "@/lib/watch-providers";

type SearchUrl = (query: string) => string;

/**
 * FIL-I66 · the services whose own id for a title opens that title (checked 2026-11-30): the id
 * comes from Wikidata. Prime Video's ids 404 as links and HBO Max's are the retired HBO ones, so
 * those two keep their search.
 */
export type WatchIds = Partial<Record<"NETFLIX" | "DISNEY" | "APPLE" | "MUBI", string>>;
type DeepPlatform = keyof WatchIds;

export const WATCH_ID_PROPERTIES: Record<TitleKind, Record<DeepPlatform, string>> = {
  MOVIE: { NETFLIX: "P1874", DISNEY: "P7595", APPLE: "P9586", MUBI: "P7299" },
  SERIES: { NETFLIX: "P1874", DISNEY: "P7596", APPLE: "P9751", MUBI: "P7299" },
};

const ID_SHAPE: Record<DeepPlatform, RegExp> = {
  NETFLIX: /^\d{5,10}$/,
  DISNEY: /^[A-Za-z0-9]{8,16}$/,
  APPLE: /^umc\.cmc\.[a-z0-9]{10,40}$/,
  MUBI: /^\d{1,9}$/,
};

/** Wikidata rows (property, value) as ids; anything not shaped like that service's id is dropped. */
export const parseWatchIds = (kind: TitleKind, rows: ReadonlyArray<{ property: string; value: string }>): WatchIds => {
  const props = WATCH_ID_PROPERTIES[kind];
  const out: WatchIds = {};
  for (const platform of Object.keys(props) as DeepPlatform[]) {
    const value = rows.find((row) => row.property === props[platform] && ID_SHAPE[platform].test(row.value))?.value;
    if (value) out[platform] = value;
  }
  return out;
};

const TITLE_URL: Record<DeepPlatform, (id: string, kind: TitleKind) => string> = {
  NETFLIX: (id) => `https://www.netflix.com/title/${id}`,
  DISNEY: (id, kind) => `https://www.disneyplus.com/${kind === "SERIES" ? "series" : "movies"}/-/${id}`,
  APPLE: (id, kind) => `https://tv.apple.com/mx/${kind === "SERIES" ? "show" : "movie"}/${id}`,
  MUBI: (id) => `https://mubi.com/es/mx/films/${id}`,
};

/** The title's own page on that service, when its id is known. */
export const platformTitleUrl = (platform: Platform, ids: WatchIds | null | undefined, kind: TitleKind): string | null => {
  const id = ids?.[platform as DeepPlatform];
  return id ? TITLE_URL[platform as DeepPlatform](id, kind) : null;
};

/**
 * Where a platform chip goes (FIL-I59): the title's search inside that service, always https.
 * Netflix (/search), Prime Video (/search), HBO Max (play.hbomax.com) and Apple TV list these paths in
 * their apple-app-site-association / app links, so on a phone the tap opens the app; the rest open
 * their own web search. Disney+ declares no search path and its web search 404s logged out, so it
 * opens the service's home (the app on a phone). `null` = no reliable URL: the JustWatch link stays.
 */
export const PLATFORM_SEARCH_URL: Record<Platform, SearchUrl | null> = {
  NETFLIX: (q) => `https://www.netflix.com/search?q=${q}`,
  PRIME: (q) => `https://www.primevideo.com/search/ref=atv_nb_sr?phrase=${q}`,
  DISNEY: () => "https://www.disneyplus.com/",
  MAX: (q) => `https://play.hbomax.com/search?q=${q}`,
  APPLE: (q) => `https://tv.apple.com/mx/search?term=${q}`,
  PARAMOUNT: (q) => `https://www.paramountplus.com/mx/search/?q=${q}`,
  CRUNCHYROLL: (q) => `https://www.crunchyroll.com/search?q=${q}`,
  VIX: (q) => `https://vix.com/es-es/search?q=${q}`,
  CLARO: (q) => `https://www.clarovideo.com/mexico/search?q=${q}`,
  MUBI: (q) => `https://mubi.com/es/mx/search/films?query=${q}`,
  PLUTO: (q) => `https://pluto.tv/latam/search?query=${q}`,
  AMCPLUS: (q) => `https://www.amcplus.com/search?q=${q}`,
  CURIOSITY: null,
  LIONSGATE: null,
};

/** Rent / buy stores that are not a subscription Platform (TMDB provider ids, MX). */
const STORE_SEARCH_URL: Record<number, SearchUrl> = {
  // Amazon Video (rentar/comprar) lives inside the Prime Video app.
  10: PLATFORM_SEARCH_URL.PRIME!,
  // Google Play Películas.
  3: (q) => `https://play.google.com/store/search?q=${q}&c=movies`,
};

/** «HBO Max Amazon Channel» is watched in Prime Video, «MGM+ Apple TV Channel» in Apple TV. */
const addOnHost = (name: string): Platform | null => {
  if (/\bamazon channel\b/i.test(name)) return "PRIME";
  if (/\bapple tv channel\b/i.test(name)) return "APPLE";
  return null;
};

const searchUrlFor = (provider: Pick<WatchProviderOffer, "providerId" | "name">): SearchUrl | null => {
  const store = STORE_SEARCH_URL[provider.providerId];
  if (store) {
    return store;
  }
  const platform = isAddOnChannel(provider)
    ? addOnHost(provider.name)
    : matchWatchProviderPlatform(provider);
  return platform ? PLATFORM_SEARCH_URL[platform] : null;
};

/**
 * The chip's href: the title's own page on that service when its id is known (FIL-I66), else the
 * service's search for `title`, else `fallback` (JustWatch), else null.
 */
export const providerWatchHref = (
  provider: Pick<WatchProviderOffer, "providerId" | "name">,
  title: string | null | undefined,
  fallback: string | null = null,
  deep?: { ids: WatchIds | null | undefined; kind: TitleKind },
): string | null => {
  const platform = isAddOnChannel(provider) || STORE_SEARCH_URL[provider.providerId] ? null : matchWatchProviderPlatform(provider);
  const own = platform && deep ? platformTitleUrl(platform, deep.ids, deep.kind) : null;
  if (own) return own;
  const query = title?.trim();
  const build = searchUrlFor(provider);
  if (!query || !build) {
    return fallback;
  }
  return build(encodeURIComponent(query));
};

/** True when the chip goes to the service itself rather than the JustWatch fallback. */
export const providerHasOwnLink = (provider: Pick<WatchProviderOffer, "providerId" | "name">) =>
  searchUrlFor(provider) !== null;

/** «Abrir en …» on a service: the title itself when its id is known, else the service's search. */
export const platformOpenHref = (platform: Platform, title: string, ids: WatchIds | null | undefined, kind: TitleKind): string | null =>
  platformTitleUrl(platform, ids, kind) ?? PLATFORM_SEARCH_URL[platform]?.(encodeURIComponent(title)) ?? null;
