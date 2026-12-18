import type { Platform } from "@/db";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { deckAvailabilityPlatform, matchWatchProviderPlatform } from "@/lib/streaming-platforms";

/**
 * Inicio's marquee (FIL-I85-1): what «Qué ver» shows of tonight's deck before the person opens
 * it. Pure: it reads the decks the sala already computes and decides nothing about them.
 */

/** A deck card as the marquee needs it. */
export type MarquesinaCard = {
  id: string;
  name: string;
  posterPath: string | null;
  platform: Platform | null;
  posterAmbient: string | null;
};

/** A marquee card as Inicio draws it (FIL-I86-1): every platform it streams on, and the lens it opens in. */
export type MarquesinaSlide = MarquesinaCard & {
  /** Where it streams today, the person's platforms first; the first one is `platform`. */
  platforms: Platform[];
  /** The deck lens it comes from, so a tap opens Qué ver on that card. */
  lens: string;
};

/** How many cards the swipeable marquee carries (FIL-I86-1); the deck has the rest. */
export const MARQUESINA_MAX = 10;

/** What the deck's cards carry besides: where it streams now, and whether it is a film at all. */
type DeckCard = MarquesinaCard & {
  flatrateProviders?: Parameters<typeof deckAvailabilityPlatform>[0]["flatrateProviders"];
  /** Hoy's closing card and its door cards are not films (FIL-I21-6, FIL-I26-3). */
  closing?: boolean;
  portal?: unknown;
};

type LensLike = { kind: string; slug?: string; titles: readonly DeckCard[] };

export type Marquesina = {
  /** The deck's first films, the one that opens it first: at most ten, never the same film twice. */
  cards: MarquesinaSlide[];
  /** Films in tonight's deck across every lens. */
  count: number;
  /** «12 en tu mazo. Abre con Blade Runner 2049, en Max.» */
  line: string;
  /** The opening film's light («r g b»), when the catalog has it. */
  ambient: string | null;
};

const AMBIENT = /^\d{1,3} \d{1,3} \d{1,3}$/;

/** A poster light goes into CSS: only a clean «r g b» does. */
const cleanAmbient = (value: string | null) => (value && AMBIENT.test(value) ? value : null);

/** `piezas` are «¿Las viste?» cards, not films to watch tonight. */
const isFilmLens = (lens: LensLike) => lens.kind !== "pieza";

/** «Netflix», «Netflix y Max», «Netflix, Max y Disney+». */
export const platformList = (platforms: readonly Platform[]) => {
  const names = platforms.map((platform) => PLATFORM_SERVICE_LABEL[platform]);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}` : (names[0] ?? "");
};

/**
 * The line under «Qué ver»: the deck's size and the card in the middle, with where it streams.
 * The opener says «Abre con»; a card the person swiped to is named alone.
 */
export const marquesinaLine = (count: number, lead: (MarquesinaCard & { platforms?: readonly Platform[] }) | null, opener = true) => {
  if (!lead || count === 0) {
    return "";
  }
  const platforms = lead.platforms ?? (lead.platform ? [lead.platform] : []);
  const where = platforms.length > 0 ? `, en ${platformList(platforms)}` : "";
  return `${count} en tu mazo. ${opener ? "Abre con " : ""}${lead.name}${where}.`;
};

/**
 * Every platform a card streams on today, the deck's own pick first, then the person's other
 * platforms in their order. Only theirs: what they can't watch tonight is not on the card.
 */
export const marquesinaPlatformsOf = (title: Pick<DeckCard, "flatrateProviders" | "platform">, userPlatforms: readonly Platform[] = []) => {
  const primary = deckAvailabilityPlatform({ flatrateProviders: title.flatrateProviders, platform: title.platform });
  const matched = new Set<Platform>();
  for (const provider of title.flatrateProviders ?? []) {
    const platform = matchWatchProviderPlatform(provider);
    if (platform) {
      matched.add(platform);
    }
  }
  const mine = userPlatforms.length > 0 ? userPlatforms.filter((platform) => matched.has(platform)) : [...matched];
  const ordered = primary && (mine.includes(primary) || mine.length === 0) ? [primary, ...mine.filter((platform) => platform !== primary)] : mine;
  return ordered;
};

export const marquesinaOf = (lenses: readonly LensLike[], userPlatforms: readonly Platform[] = []): Marquesina | null => {
  const films = lenses.filter(isFilmLens);
  const seen = new Set<string>();
  const ordered: MarquesinaSlide[] = [];
  for (const lens of films) {
    for (const title of lens.titles) {
      if (title.closing || title.portal || seen.has(title.id)) {
        continue;
      }
      seen.add(title.id);
      // Where it streams today wins over the platform saved with the title, as in the deck.
      const platforms = marquesinaPlatformsOf(title, userPlatforms);
      ordered.push({
        id: title.id,
        name: title.name,
        posterPath: title.posterPath,
        posterAmbient: title.posterAmbient,
        platform: platforms[0] ?? null,
        platforms,
        lens: lens.slug ?? lens.kind,
      });
    }
  }
  const lead = ordered[0] ?? null;
  if (!lead) {
    return null;
  }
  // Posters carry the marquee: a card without one waits in the deck, unless it is the opener.
  const withPoster = ordered.filter((title, index) => index === 0 || title.posterPath);
  return {
    cards: withPoster.slice(0, MARQUESINA_MAX).map((card) => ({ ...card, posterAmbient: cleanAmbient(card.posterAmbient) })),
    count: ordered.length,
    line: marquesinaLine(ordered.length, lead),
    ambient: cleanAmbient(lead.posterAmbient),
  };
};

/** Params that used to open the deck at «/»: links carrying any of them land in Qué ver, unchanged. */
export const DECK_PARAMS = ["lente", "categoria", "carta", "tengo", "animo", "mode", "view", "month", "day", "kind", "platform", "sort", "minePlatforms", "seriesStatus"] as const;

/** Where an old «/?lente=…&carta=…» link goes: the same query on Qué ver; null when none of it is the deck's. */
export const deckRedirectTarget = (params: Record<string, string | string[] | undefined>, queVerPath: string) => {
  const query = new URLSearchParams();
  for (const key of DECK_PARAMS) {
    const value = params[key];
    for (const item of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, item);
    }
  }
  return query.size > 0 ? `${queVerPath}?${query.toString()}` : null;
};

/**
 * The empty marquee of an account without platforms (FIL-88). What it already saved (the three of
 * Bienvenida, say) is counted, so it knows those titles wait for that one step.
 */
export const sinPlataformasLine = (queueSize: number) =>
  queueSize > 0
    ? `Ya guardaste ${queueSize === 1 ? "1 título" : `${queueSize} títulos`}. Elige tus plataformas y Qué ver te dice cuál puedes ver hoy.`
    : "Qué ver solo muestra lo incluido en tus suscripciones de México. Elígelas en Perfil.";
