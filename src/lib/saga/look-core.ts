import { sagaDisplayName, type Saga, type SagaPart } from "./index";
import type { SagaProgress } from "./progress-core";
import type { SagaPartWhere } from "./where-core";

/**
 * The rules behind La saga's new look (FIL-IDEA39), pure so they can be tested:
 * the clean name and «N películas · año–año» for the header, which part «te
 * toca» next, and the logo chip for where to see a part. One general rule
 * each, never a case per saga.
 */

const TRAILING_ELLIPSIS = /(\.{2,}|…)\s*$/;

/**
 * The saga's name without «Colección»; when TMDB's name trails off («Antes
 * de...»), part 1's title instead, so the header never reads as cut.
 */
export const sagaCleanName = (saga: Pick<Saga, "name" | "parts">) => {
  const name = sagaDisplayName(saga.name);
  if (!name || TRAILING_ELLIPSIS.test(name)) {
    return saga.parts[0]?.name ?? name.replace(TRAILING_ELLIPSIS, "").trim();
  }
  return name;
};

/** «3 películas · 1995–2013»; one year stands alone, no year drops the span. */
export const sagaSpanLine = (saga: Pick<Saga, "parts">) => {
  const count = saga.parts.length;
  const films = `${count} ${count === 1 ? "película" : "películas"}`;
  const years = saga.parts.map((part) => part.year).filter((year): year is number => year !== null);
  if (years.length === 0) {
    return films;
  }
  const first = Math.min(...years);
  const last = Math.max(...years);
  return `${films} · ${first === last ? first : `${first}–${last}`}`;
};

export type SagaNext =
  | { kind: "next"; part: SagaPart; direction: "after" | "before" }
  /** Every part watched: «Completaste la saga». */
  | { kind: "complete" }
  /** Only the open film is left: nothing to point at. */
  | { kind: "only-this" };

/**
 * The part «te toca»: the unwatched one nearest the open film, the later one
 * when two are as near («Después de esta» before «Antes de esta»).
 */
export const sagaNextPart = (saga: Saga, progress: SagaProgress): SagaNext => {
  const unwatched = saga.parts.filter((part) => !progress.byTmdbId[part.tmdbId]?.watched);
  if (unwatched.length === 0) {
    return { kind: "complete" };
  }
  const candidates = unwatched.filter((part) => !part.current);
  if (candidates.length === 0) {
    return { kind: "only-this" };
  }
  const distance = (part: SagaPart) => Math.abs(part.part - saga.currentPart);
  const [nearest] = [...candidates].sort(
    (a, b) => distance(a) - distance(b) || b.part - a.part,
  );
  return { kind: "next", part: nearest, direction: nearest.part > saga.currentPart ? "after" : "before" };
};

const STORE_CHANNEL = /\s+(amazon|apple tv|roku premium|prime video)\s+channel\s*$/i;

/**
 * A chip's platform name, short enough for a 150 px poster: the store channel a
 * service rides on is dropped («Diamond Films Amazon Channel» → «Diamond
 * Films»). Rent and buy words («Renta en …») are kept as they are.
 */
export const sagaShortPlatformName = (label: string) =>
  label
    .replace(STORE_CHANNEL, "")
    .replace(/\bParamount Plus\b/g, "Paramount+")
    .replace(/^Amazon Prime Video$/, "Prime Video")
    .trim();

export type SagaLogoChip = {
  /** The word kept beside the logo: «TUYA», «Renta» or «Compra»; none for another included platform. */
  word: "TUYA" | "Renta" | "Compra" | null;
  /** The platform's short name: the logo's accessible name and its hover/long-press title. */
  platform: string;
  /** Drawn in a square when TMDB has no logo for the platform. */
  initial: string;
};

const STORE_WORD = /^(Renta|Compra) en\s+/;

/**
 * Where to see a part as a logo chip (FIL-IDEA39, decision 4): the platform's
 * logo instead of its name, with «TUYA», «Renta» or «Compra» still in a word.
 * Null when the part cannot be seen in Mexico: that stays written.
 */
export const sagaLogoChip = (where: Pick<SagaPartWhere, "kind" | "label">): SagaLogoChip | null => {
  if (where.kind === "none") {
    return null;
  }
  const store = where.label.match(STORE_WORD);
  const platform = sagaShortPlatformName(where.label.replace(STORE_WORD, ""));
  const word = where.kind === "mine" ? "TUYA" : store ? (store[1] as "Renta" | "Compra") : null;
  return { word, platform, initial: platform.charAt(0).toUpperCase() };
};
