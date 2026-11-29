import type { TitleKind } from "@/db/schema";
import type { TonightGenre, TonightKeyword } from "@/lib/tonight/types";
import { languageName } from "@/lib/watchlist-chips";

/**
 * «Nunca me muestres» (FIL-I64-2), pure. One person's list of kinds of title they never want
 * dealt. A confirmed entry is a hard filter in Para ti (every antojo, the opening shelves) and in
 * Hoy's recommended cards; a proposed one (Filmia's guess from the history) only weighs as the
 * phase 1 «never» penalty until the person answers; a rejected one is never proposed again.
 * What the person says always wins over what Filmia guessed.
 */

export const NEVER_TYPES = ["kind", "lang", "genre", "animation-family", "group"] as const;
export type NeverType = (typeof NEVER_TYPES)[number];

export type NeverEntry = {
  type: NeverType;
  /** `SERIES` | `MOVIE`; ISO 639-1; a TMDB genre id as text; `1` for animation-family; a group id. */
  value: string;
  source: "person" | "filmia";
  state: "confirmed" | "proposed" | "rejected";
  /** ISO time of the last change. */
  at: string;
};

/**
 * Named keyword groups. Superheroes: TMDB keyword ids read from TMDB's own keyword payloads in the
 * catalog on 2026-11-28 («based on comic» left out: it also covers Persepolis or Road to Perdition).
 */
export const KEYWORD_GROUPS = {
  superheroes: {
    label: "Superhéroes",
    keywordIds: [9715, 180547, 155030, 180734, 265979, 213104, 312528, 272493, 229266],
  },
} as const;
export type KeywordGroup = keyof typeof KEYWORD_GROUPS;

const isGroup = (value: string): value is KeywordGroup => Object.hasOwn(KEYWORD_GROUPS, value);

/** What a title needs for the match: the same fields Para ti and Hoy already hold. */
export type NeverShape = {
  kind: TitleKind;
  originalLanguage: string | null;
  genres: readonly Pick<TonightGenre, "id">[];
  keywords: readonly Pick<TonightKeyword, "id">[];
};

/** Animation for the family: movies Animación + Familia, series Kids. */
export const isAnimationFamilyShape = (title: Pick<NeverShape, "genres">) => {
  const ids = new Set(title.genres.map((genre) => genre.id));
  return (ids.has(16) && ids.has(10751)) || ids.has(10762);
};

export const entryKey = (entry: Pick<NeverEntry, "type" | "value">) => `${entry.type}:${entry.value}`;

/** Whether a title falls under one entry. */
export const matchesEntry = (entry: Pick<NeverEntry, "type" | "value">, title: NeverShape): boolean => {
  switch (entry.type) {
    case "kind":
      return title.kind === entry.value;
    case "lang":
      return title.originalLanguage === entry.value;
    case "genre":
      return title.genres.some((genre) => String(genre.id) === entry.value);
    case "animation-family":
      return isAnimationFamilyShape(title);
    case "group": {
      if (!isGroup(entry.value)) return false;
      const ids = new Set<number>(KEYWORD_GROUPS[entry.value].keywordIds);
      return title.keywords.some((keyword) => ids.has(keyword.id));
    }
  }
};

/** The confirmed entries: the hard filter. */
export const confirmedEntries = (list: readonly NeverEntry[]) => list.filter((entry) => entry.state === "confirmed");

/** Whether a title is hidden for good by the person's list. */
export const isNeverShown = (list: readonly NeverEntry[], title: NeverShape) =>
  confirmedEntries(list).some((entry) => matchesEntry(entry, title));

/** A typed, checked entry value, or null when it makes no sense. */
export const validEntry = (type: unknown, value: unknown): Pick<NeverEntry, "type" | "value"> | null => {
  if (typeof type !== "string" || typeof value !== "string" || !(NEVER_TYPES as readonly string[]).includes(type)) return null;
  const t = type as NeverType;
  if (t === "kind") return value === "SERIES" || value === "MOVIE" ? { type: t, value } : null;
  if (t === "lang") return /^[a-z]{2}$/.test(value) ? { type: t, value } : null;
  if (t === "genre") return /^\d{1,6}$/.test(value) ? { type: t, value } : null;
  if (t === "animation-family") return { type: t, value: "1" };
  return isGroup(value) ? { type: t, value } : null;
};

/** Parse the stored jsonb: unknown or broken entries are dropped. */
export const parseNeverList = (raw: unknown): NeverEntry[] => {
  if (!Array.isArray(raw)) return [];
  const out: NeverEntry[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const entry = validEntry(record.type, record.value);
    if (!entry || seen.has(entryKey(entry))) continue;
    const source = record.source === "person" ? "person" : "filmia";
    const state =
      record.state === "confirmed" || record.state === "rejected" || record.state === "proposed" ? record.state : "proposed";
    out.push({ ...entry, source, state, at: typeof record.at === "string" ? record.at : new Date(0).toISOString() });
    seen.add(entryKey(entry));
  }
  return out;
};

/**
 * Set one entry's state. The person's answer replaces whatever was there; a «filmia» proposal
 * never overwrites a person's entry, nor a rejected one.
 */
export const upsertEntry = (
  list: readonly NeverEntry[],
  entry: Pick<NeverEntry, "type" | "value" | "source" | "state">,
  now: Date,
): NeverEntry[] => {
  const key = entryKey(entry);
  const existing = list.find((item) => entryKey(item) === key);
  if (existing && entry.source === "filmia" && (existing.source === "person" || existing.state !== "proposed")) {
    return [...list];
  }
  const next: NeverEntry = { type: entry.type, value: entry.value, source: entry.source, state: entry.state, at: now.toISOString() };
  return existing ? list.map((item) => (entryKey(item) === key ? next : item)) : [...list, next];
};

/** Remove an entry (the person's «Quitar»): it goes back to «rejected» so Filmia does not propose it again. */
export const removeEntry = (list: readonly NeverEntry[], entry: Pick<NeverEntry, "type" | "value">, now: Date) =>
  upsertEntry(list, { ...entry, source: "person", state: "rejected" }, now);

/** Dimension key (`src/lib/para-ti/taste.ts`) of an entry, when there is one. */
export const dimensionKeyOf = (entry: Pick<NeverEntry, "type" | "value">): string | null => {
  if (entry.type === "kind") return `kind:${entry.value}`;
  if (entry.type === "lang") return `lang:${entry.value}`;
  if (entry.type === "genre") return `genre:${entry.value}`;
  if (entry.type === "animation-family") return "anim";
  return null;
};

/** The entry a dimension key stands for (the reverse of dimensionKeyOf). */
export const entryOfDimensionKey = (key: string): Pick<NeverEntry, "type" | "value"> | null => {
  if (key === "anim") return { type: "animation-family", value: "1" };
  const [prefix, value] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
  if (prefix === "kind") return validEntry("kind", value);
  if (prefix === "lang") return validEntry("lang", value);
  if (prefix === "genre") return validEntry("genre", value);
  return null;
};

/** How an entry reads in «Casi nunca» and in the sheet. */
export const entryLabel = (entry: Pick<NeverEntry, "type" | "value">, genreNames: ReadonlyMap<number, string> = new Map()) => {
  switch (entry.type) {
    case "kind":
      return entry.value === "SERIES" ? "Series" : "Películas";
    case "lang":
      return `Cine en ${languageName(entry.value).toLowerCase()}`;
    case "genre":
      return genreNames.get(Number(entry.value)) ?? GENRE_LABELS[Number(entry.value)] ?? "Un género";
    case "animation-family":
      return "Animación familiar";
    case "group":
      return isGroup(entry.value) ? KEYWORD_GROUPS[entry.value].label : "Un grupo";
  }
};

/** Spanish names of the genres the sheet offers (TMDB ids). */
export const GENRE_LABELS: Record<number, string> = {
  27: "Terror",
  10749: "Romance",
  99: "Documental",
  10402: "Música",
  37: "Western",
  10752: "Bélica",
  878: "Ciencia ficción",
  14: "Fantasía",
};

/** The common entries the «Agregar» sheet and Bienvenida offer, in order. */
export const COMMON_ENTRIES: ReadonlyArray<Pick<NeverEntry, "type" | "value">> = [
  { type: "kind", value: "SERIES" },
  { type: "animation-family", value: "1" },
  { type: "group", value: "superheroes" },
  { type: "genre", value: "27" },
];
