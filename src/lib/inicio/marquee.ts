import type { CoverflowTitle } from "@/components/coverflow/types";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { formatAmbientRgb, parseAmbientRgb } from "@/lib/poster-ambient";
import { deckAvailabilityPlatform } from "@/lib/streaming-platforms";
import type { TonightCard, TonightDecks } from "@/lib/tonight-store";
import { dayPartOf, nightEndsLabel } from "@/lib/tonight/time";
import type { NightEnds } from "@/lib/tonight";

/** Qué ver's marquee on Inicio (FIL-I85-1): up to three real posters of today's deck. */
export type InicioMarquee = {
  /** The first card sits in the middle; the rest flank it. Never more than three. */
  posters: Array<Pick<CoverflowTitle, "id" | "name" | "posterPath">>;
  count: number;
  line: string;
  /** «r g b» of the middle poster (the catalog's ambient colour), null when it has none. */
  glow: string | null;
};

const isFilm = (card: TonightCard) => !card.closing && !card.portal;

/** The deck people open first: its first lens, the cards that are titles (not doors or the closing card). */
export const deckCards = (decks: Pick<TonightDecks, "lenses">): TonightCard[] =>
  (decks.lenses[0]?.titles ?? []).filter(isFilm);

export const marqueeLine = (cards: ReadonlyArray<Pick<TonightCard, "name" | "platform" | "flatrateProviders">>) => {
  if (cards.length === 0) {
    return "";
  }
  const first = cards[0];
  const platform = deckAvailabilityPlatform({
    flatrateProviders: first.flatrateProviders,
    platform: first.platform,
  });
  const where = platform ? `, en ${PLATFORM_SERVICE_LABEL[platform]}` : "";
  return `${cards.length} en tu mazo. Abre con ${first.name}${where}.`;
};

export const buildMarquee = (decks: Pick<TonightDecks, "lenses">): InicioMarquee | null => {
  const cards = deckCards(decks);
  if (cards.length === 0) {
    return null;
  }
  const ambient = parseAmbientRgb(cards[0].posterAmbient);
  return {
    posters: cards.slice(0, 3).map(({ id, name, posterPath }) => ({ id, name, posterPath })),
    count: cards.length,
    line: marqueeLine(cards),
    glow: ambient ? formatAmbientRgb(ambient) : null,
  };
};

/** «Esta noche · hasta las 01:00» at night, «Para esta noche» by day. */
export const marqueeEyebrow = (now: Date | null, nightEnds: NightEnds) => {
  if (now && dayPartOf(now, nightEnds) === "noche") {
    return `Esta noche · hasta las ${nightEndsLabel(now, nightEnds)}`;
  }
  return "Para esta noche";
};

/** Params that used to open the deck at «/»: links carrying any of them land in Qué ver, unchanged. */
export const DECK_PARAMS = [
  "lente", "categoria", "carta", "tengo", "animo", "mode", "view", "month", "day", "kind",
  "platform", "sort", "minePlatforms", "seriesStatus",
] as const;

/** Where an old «/?lente=…&carta=…» link goes: the same query on Qué ver; null when none of it is deck's. */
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
