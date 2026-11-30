import type { Platform, TitleKind } from "@/db/enums";
import type { SessionCandidate } from "@/lib/sesion/engine";

/**
 * FIL-I65-4 · the candidates as they travel to the browser: columns instead of objects (no key
 * repeated 800 times), and each title's traits as one short string, one character per trait.
 * Traits go from 0–100 to 0–90 (the engine standardizes every dial, so the scale does not matter
 * and the rounding is under one point). The catalog id is not sent: it is a hash of kind and TMDB
 * id, so the browser keys titles as `M603` / `S1396` and the server maps them back
 * (`catalogIdFromKey`). The poster glow colour stays on the server. Pure; shared by both sides.
 */

/** 91 printable characters that need no escaping in JSON (35–126 without the backslash). */
const ALPHABET = Array.from({ length: 92 }, (_, at) => String.fromCharCode(35 + at))
  .filter((char) => char !== "\\")
  .join("");
const LEVELS = ALPHABET.length - 1;
const DECODE = new Map([...ALPHABET].map((char, at) => [char, at]));

export const encodeTraits = (traits: readonly number[] | null) =>
  traits ? traits.map((value) => ALPHABET[Math.round((Math.max(0, Math.min(100, value)) / 100) * LEVELS)]!).join("") : "";

export const decodeTraits = (text: string): number[] | null =>
  text ? [...text].map((char) => Math.round(((DECODE.get(char) ?? 0) / LEVELS) * 100)) : null;

/** The browser's key of a title: kind letter + TMDB id. */
export const titleKey = (kind: TitleKind, tmdbId: number) => `${kind === "SERIES" ? "S" : "M"}${tmdbId}`;

export const parseTitleKey = (key: unknown): { kind: TitleKind; tmdbId: number } | null => {
  if (typeof key !== "string") return null;
  const match = /^([MS])(\d{1,10})$/.exec(key);
  return match ? { kind: match[1] === "S" ? "SERIES" : "MOVIE", tmdbId: Number(match[2]) } : null;
};

export type PackedCandidates = {
  tmdbId: number[];
  /** "M" movie, "S" series. */
  kind: string;
  name: string[];
  year: Array<number | null>;
  runtime: Array<number | null>;
  poster: Array<string | null>;
  imdb: Array<number | null>;
  rt: Array<number | null>;
  platform: Array<Platform | null>;
  /** One character per title: bit 1 onMine, 2 saved, 4 recent, as "0"–"7". */
  flags: string;
  known: number[];
  traits: string[];
  base: number[];
};

export const packCandidates = (list: readonly SessionCandidate[]): PackedCandidates => ({
  tmdbId: list.map((item) => item.tmdbId),
  kind: list.map((item) => (item.kind === "SERIES" ? "S" : "M")).join(""),
  name: list.map((item) => item.name),
  year: list.map((item) => item.year),
  runtime: list.map((item) => item.runtimeMinutes),
  poster: list.map((item) => item.posterPath),
  imdb: list.map((item) => item.imdbRating),
  rt: list.map((item) => item.rtScore),
  platform: list.map((item) => item.platform),
  flags: list.map((item) => String((item.onMine ? 1 : 0) | (item.saved ? 2 : 0) | (item.recent ? 4 : 0))).join(""),
  known: list.map((item) => Math.round(item.known * 100) / 100),
  traits: list.map((item) => encodeTraits(item.traits)),
  base: list.map((item) => Math.round(item.base * 1000) / 1000),
});

export const unpackCandidates = (packed: PackedCandidates): SessionCandidate[] =>
  packed.tmdbId.map((tmdbId, at) => {
    const flags = Number(packed.flags[at] ?? "0");
    const kind: TitleKind = packed.kind[at] === "S" ? "SERIES" : "MOVIE";
    return {
      id: titleKey(kind, tmdbId),
      tmdbId,
      kind,
      name: packed.name[at]!,
      year: packed.year[at] ?? null,
      runtimeMinutes: packed.runtime[at] ?? null,
      posterPath: packed.poster[at] ?? null,
      posterAmbient: null,
      imdbRating: packed.imdb[at] ?? null,
      rtScore: packed.rt[at] ?? null,
      platform: packed.platform[at] ?? null,
      onMine: (flags & 1) !== 0,
      saved: (flags & 2) !== 0,
      recent: (flags & 4) !== 0,
      known: packed.known[at]!,
      traits: decodeTraits(packed.traits[at] ?? ""),
      base: packed.base[at]!,
    };
  });
