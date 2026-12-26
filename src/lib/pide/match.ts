import type { Platform, TitleKind } from "@/db/enums";
import { isAddOnChannel, isUserStreamingProvider, matchWatchProviderPlatform, providerDisplayName } from "@/lib/streaming-platforms";
import type { WatchProviderOffer, WatchProvidersMxData } from "@/lib/watch-providers";

/**
 * FIL-I66-1 · pure checks after Claude proposes: which TMDB title it meant, and how it can be
 * seen in Mexico. Rentals count (Jorge); a title Mexico does not offer at all is dropped.
 */

export type TmdbHit = {
  tmdbId: number;
  kind: TitleKind;
  /** The es-MX name TMDB gives. */
  name: string;
  originalName: string | null;
  year: number | null;
  posterPath: string | null;
  popularity: number;
};

const fold = (value: string | null | undefined) =>
  (value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/**
 * The search result Claude meant: same year (±1, release dates differ by country) and, among
 * those, a name that matches, then the most popular. A hit without a year match is never taken:
 * a wrong film is worse than a missing one.
 */
export const pickTmdbMatch = (hits: readonly TmdbHit[], wanted: { title: string; originalTitle: string; year: number }): TmdbHit | null => {
  const names = new Set([fold(wanted.title), fold(wanted.originalTitle)].filter(Boolean));
  const scored = hits.flatMap((hit) => {
    if (hit.year == null || Math.abs(hit.year - wanted.year) > 1) return [];
    const nameMatch = names.has(fold(hit.name)) || names.has(fold(hit.originalName));
    return [{ hit, rank: (nameMatch ? 0 : 2) + (hit.year === wanted.year ? 0 : 1) }];
  });
  scored.sort((a, b) => a.rank - b.rank || b.hit.popularity - a.hit.popularity);
  const best = scored[0];
  // A year match whose name differs counts only when it is the sole candidate of that year.
  if (!best) return null;
  if (best.rank >= 2 && scored.filter((item) => item.rank === best.rank).length > 1) return null;
  return best.hit;
};

/**
 * `channel`: a paid add-on sold through another service («Sony One Amazon Channel»). `none`: Mexico
 * does not offer it; only the title the person was looking for is shown like that.
 */
export type WhereTier = "mine" | "stream" | "channel" | "rent" | "buy" | "none";


export type Where = {
  tier: WhereTier;
  /** What the page says: «En tu Netflix», «En MUBI», «Renta en Apple TV». */
  label: string;
  /** The streaming service it is on, when Filmia knows it (opens the app); null for stores. */
  platform: Platform | null;
};

/** The title they looked for exists, but nobody streams, rents or sells it in Mexico today. */
export const NOWHERE: Where = { tier: "none", label: "Hoy no está en ninguna plataforma en México", platform: null };

const first = (offers: readonly WatchProviderOffer[]) => offers.find((offer) => !isAddOnChannel(offer)) ?? offers[0] ?? null;

/** Best way to see it in Mexico for this person, or null when Mexico does not offer it. */
export const whereToWatch = (data: WatchProvidersMxData | null, mine: readonly Platform[]): Where | null => {
  if (!data) return null;
  const own = data.flatrate.find((offer) => isUserStreamingProvider(offer, mine));
  if (own) {
    const platform = matchWatchProviderPlatform(own);
    return { tier: "mine", label: `En tu ${providerDisplayName(own)}`, platform };
  }
  const stream = first(data.flatrate);
  if (stream && !isAddOnChannel(stream)) return { tier: "stream", label: `En ${providerDisplayName(stream)}`, platform: matchWatchProviderPlatform(stream) };
  // An add-on channel costs extra on top of the service that sells it: said plainly, never «tuya».
  if (stream) return { tier: "channel", label: `Canal extra: ${stream.name.replace(/\s+(Amazon|Apple TV)\s+Channel$/i, "")} en ${/apple/i.test(stream.name) ? "Apple TV" : "Prime Video"}`, platform: null };
  // Stores keep TMDB's own name: renting on «Apple TV» is not the Apple TV+ subscription.
  const rent = first(data.rent);
  if (rent) return { tier: "rent", label: `Renta en ${rent.name}`, platform: null };
  const buy = first(data.buy);
  if (buy) return { tier: "buy", label: `Compra en ${buy.name}`, platform: null };
  return null;
};

/**
 * Every known service it streams on in Mexico, the person's own first (FIL-128): the logos on the
 * card. Add-on channels are left out: they cost extra on top of the service that sells them.
 */
export const streamingPlatformsOf = (data: WatchProvidersMxData | null, mine: readonly Platform[]): Platform[] => {
  if (!data) return [];
  const found: Platform[] = [];
  for (const offer of data.flatrate) {
    if (isAddOnChannel(offer)) continue;
    const platform = matchWatchProviderPlatform(offer);
    if (platform && !found.includes(platform)) found.push(platform);
  }
  return [...found.filter((platform) => mine.includes(platform)), ...found.filter((platform) => !mine.includes(platform))];
};

/** How far down Claude's list a title on the person's own platforms may come up to the front. */
export const FRONT_REACH = 6;

/**
 * The order the page shows: Claude's, except that «Creo que es esta» is the best of Claude's first
 * picks they can play now on their own platforms, when one is near the top. Rentals stay in the list.
 */
export const frontFirst = <T extends { rank: number; where: Pick<Where, "tier"> }>(titles: readonly T[]): T[] => {
  const ordered = [...titles].sort((a, b) => a.rank - b.rank);
  const at = ordered.slice(0, FRONT_REACH).findIndex((title) => title.where.tier === "mine");
  if (at <= 0) return ordered;
  return [ordered[at]!, ...ordered.slice(0, at), ...ordered.slice(at + 1)];
};
