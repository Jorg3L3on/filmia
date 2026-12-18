import type { Platform } from "@/db";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";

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

type LensLike = { kind: string; titles: readonly MarquesinaCard[] };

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
      if (!seen.has(title.id)) {
        seen.add(title.id);
        ordered.push(title);
      }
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
