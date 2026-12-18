import type { Platform } from "@/db";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { deckAvailabilityPlatform } from "@/lib/streaming-platforms";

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

/** What the deck's cards carry besides: where it streams now, and whether it is a film at all. */
type DeckCard = MarquesinaCard & {
  flatrateProviders?: Parameters<typeof deckAvailabilityPlatform>[0]["flatrateProviders"];
  /** Hoy's closing card and its door cards are not films (FIL-I21-6, FIL-I26-3). */
  closing?: boolean;
  portal?: unknown;
};

type LensLike = { kind: string; titles: readonly DeckCard[] };

export type Marquesina = {
  /** The deck's first films, the one that opens it first: at most five, never the same film twice. */
  cards: MarquesinaCard[];
  /** Films in tonight's deck across every lens. */
  count: number;
  /** «12 en tu mazo. Abre con Blade Runner 2049, en Max.» */
  line: string;
  /** The opening film's light («r g b»), when the catalog has it. */
  ambient: string | null;
};

const AMBIENT = /^\d{1,3} \d{1,3} \d{1,3}$/;

/** `piezas` are «¿Las viste?» cards, not films to watch tonight. */
const isFilmLens = (lens: LensLike) => lens.kind !== "pieza";

export const marquesinaLine = (count: number, lead: MarquesinaCard | null) => {
  if (!lead || count === 0) {
    return "";
  }
  const where = lead.platform ? `, en ${PLATFORM_SERVICE_LABEL[lead.platform]}` : "";
  return `${count} en tu mazo. Abre con ${lead.name}${where}.`;
};

export const marquesinaOf = (lenses: readonly LensLike[]): Marquesina | null => {
  const films = lenses.filter(isFilmLens);
  const seen = new Set<string>();
  const ordered: MarquesinaCard[] = [];
  for (const lens of films) {
    for (const title of lens.titles) {
      if (title.closing || title.portal || seen.has(title.id)) {
        continue;
      }
      seen.add(title.id);
      // Where it streams today wins over the platform saved with the title, as in the deck.
      ordered.push({ ...title, platform: deckAvailabilityPlatform({ flatrateProviders: title.flatrateProviders, platform: title.platform }) });
    }
  }
  const lead = ordered[0] ?? null;
  if (!lead) {
    return null;
  }
  // Posters carry the marquee: a card without one waits in the deck, unless it is the opener.
  const withPoster = ordered.filter((title, index) => index === 0 || title.posterPath);
  return {
    cards: withPoster.slice(0, 5).map(({ id, name, posterPath, platform, posterAmbient }) => ({ id, name, posterPath, platform, posterAmbient })),
    count: ordered.length,
    line: marquesinaLine(ordered.length, lead),
    ambient: lead.posterAmbient && AMBIENT.test(lead.posterAmbient) ? lead.posterAmbient : null,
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
