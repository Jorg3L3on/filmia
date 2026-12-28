import { FAVORITAS_SLUG } from "@/lib/list-slugs";
import { correctedKeys, type Correction } from "@/lib/gusto/corrections";
import {
  dimensionKeyOf,
  entryKey,
  entryLabel,
  entryOfDimensionKey,
  GENRE_LABELS,
  type NeverEntry,
} from "@/lib/gusto/never-list";
import { decadeOf } from "@/lib/tonight/features";
import type { TonightTitle } from "@/lib/tonight/types";
import { TONE_BAR, scoreToneRules, type ToneAxis, type ToneProfile } from "@/lib/tone/rules";
import { joinEs } from "@/lib/tonight/score";

/**
 * «Tu gusto» built from rules (FIL-I64-2), pure: what Filmia can say about a person without AI.
 * Three groups: «Lo tuyo» (directors, moods, a decade), «Casi nunca» (the never-list and Filmia's
 * proposals) and «Quieres explorar» (what they save far more than they watch). Each line carries
 * one sentence of evidence. Lines the person corrected are left out. The Claude portrait
 * (FIL-I64-3) fills the same shape.
 */

/** Under this many titles (watched + saved) the screen says «Todavía te conozco poco». */
export const GUSTO_MIN_TITLES = 20;
/** Proposals need a history this long (the phase 1 hard «never» threshold). */
export const PROPOSE_MIN_LIBRARY = 100;
const PROPOSE_MAX_SHARE = 0.01;
const DIRECTOR_MIN_WATCHED = 3;
const DIRECTOR_MIN_MEAN = 8;
const DIRECTOR_LIMIT = 4;
const DECADE_MIN_RATED = 5;
const MOOD_MIN_TITLES = 3;
const EXPLORE_MIN_SAVED = 5;
/** Languages Filmia may propose: the ones Para ti's pools actually deal. */
const PROPOSABLE_LANGUAGES = ["ko", "ja", "es", "fr", "hi", "it", "de", "zh", "tr", "th"] as const;

export type GustoLine = {
  /** Stable id for corrections: `dir:525`, `mood:laugh`, `decade:1990`, `explore:genre:27`, `vena:<id>`. */
  key: string;
  name: string;
  evidence: string;
};

export type NeverLine = {
  entry: Pick<NeverEntry, "type" | "value">;
  key: string;
  name: string;
  evidence: string;
  state: "confirmed" | "proposed";
  source: "person" | "filmia";
};

export type GustoView = {
  /** Watched + saved. */
  size: number;
  source: "rules" | "ai";
  tuyo: GustoLine[];
  nunca: NeverLine[];
  explorar: GustoLine[];
};

export type GustoInput = {
  library: readonly TonightTitle[];
  neverList: readonly NeverEntry[];
  corrections: readonly Correction[];
  toneOf?: (title: TonightTitle) => ToneProfile;
};

const MOOD_LABEL: Record<ToneAxis, string> = {
  laugh: "Para reír",
  cry: "Para llorar",
  fear: "Para tener miedo",
  adrenaline: "Para la adrenalina",
  think: "Para pensar",
};
const AXES: readonly ToneAxis[] = ["laugh", "cry", "fear", "adrenaline", "think"];

/**
 * Genres that can name a mood (TMDB ids, movie and TV): «Para reír: drama» says nothing, so a
 * mood's line only picks among the genres that belong to it.
 */
const MOOD_GENRES: Record<ToneAxis, ReadonlySet<number>> = {
  laugh: new Set([35, 16, 10749, 80, 10751, 10402, 12, 14]),
  cry: new Set([18, 10749, 36, 10752, 10402, 10751]),
  fear: new Set([27, 53, 9648, 878, 14, 10765]),
  adrenaline: new Set([28, 12, 53, 80, 878, 10752, 10759, 10765]),
  think: new Set([18, 878, 9648, 36, 99, 80, 10768]),
};
/** At most this many languages among Filmia's proposals: the rest would bury the list. */
const PROPOSE_MAX_LANGUAGES = 2;

/** Stars as the UI shows them (10 → 5★). Only for ratings the person gave in stars. */
const stars = (rating: number) => {
  const value = rating / 2;
  return `${Number.isInteger(value) ? value : value.toFixed(1)}★`;
};

const isSaved = (title: TonightTitle) => title.watchedAt == null && title.seriesStatus !== "DROPPED";
const starRated = (title: TonightTitle) => title.watchedAt != null && title.rating != null && !title.ratingImplied;
const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const directorLines = (library: readonly TonightTitle[]): GustoLine[] => {
  const byPerson = new Map<number, { name: string; watched: number; ratings: number[] }>();
  for (const title of library) {
    if (title.watchedAt == null) continue;
    for (const person of title.people) {
      if (person.role === "cast") continue;
      const entry = byPerson.get(person.id) ?? { name: person.name, watched: 0, ratings: [] };
      entry.watched += 1;
      if (starRated(title)) entry.ratings.push(title.rating!);
      byPerson.set(person.id, entry);
    }
  }
  return [...byPerson.entries()]
    .filter(([, entry]) => entry.watched >= DIRECTOR_MIN_WATCHED && entry.ratings.length >= 2 && mean(entry.ratings) >= DIRECTOR_MIN_MEAN)
    .sort((a, b) => mean(b[1].ratings) - mean(a[1].ratings) || b[1].watched - a[1].watched)
    .slice(0, DIRECTOR_LIMIT)
    .map(([id, entry]) => ({
      key: `dir:${id}`,
      name: entry.name,
      evidence: `Viste ${plural(entry.watched, "suya", "suyas")}; les das ${stars(mean(entry.ratings))} en promedio.`,
    }));
};

const moodLines = (library: readonly TonightTitle[], toneOf: (title: TonightTitle) => ToneProfile): GustoLine[] => {
  const lines: GustoLine[] = [];
  for (const axis of AXES) {
    const byGenre = new Map<number, { name: string; ratings: number[] }>();
    for (const title of library) {
      if (title.watchedAt == null || title.rating == null) continue;
      if (toneOf(title)[axis] < TONE_BAR[axis]) continue;
      for (const genre of title.genres) {
        if (!MOOD_GENRES[axis].has(genre.id)) continue;
        const entry = byGenre.get(genre.id) ?? { name: genre.name, ratings: [] };
        entry.ratings.push(title.rating);
        byGenre.set(genre.id, entry);
      }
    }
    const best = [...byGenre.values()]
      .filter((entry) => entry.ratings.length >= MOOD_MIN_TITLES)
      .sort((a, b) => mean(b.ratings) - mean(a.ratings) || b.ratings.length - a.ratings.length)
      .slice(0, 2);
    if (best.length === 0) continue;
    const total = new Set(
      library.filter((title) => title.watchedAt != null && title.rating != null && toneOf(title)[axis] >= TONE_BAR[axis]).map((title) => title.id),
    ).size;
    lines.push({
      key: `mood:${axis}`,
      name: `${MOOD_LABEL[axis]}: ${joinEs(best.map((entry) => entry.name.toLowerCase()))}`,
      evidence: `De ${plural(total, "título calificado", "títulos calificados")} de ese ánimo, ${best.length > 1 ? "son los géneros" : "es el género"} que mejor calificas.`,
    });
  }
  return lines;
};

const decadeLine = (library: readonly TonightTitle[]): GustoLine | null => {
  const byDecade = new Map<number, number[]>();
  for (const title of library) {
    if (!starRated(title)) continue;
    const decade = decadeOf(title.year);
    if (!decade) continue;
    byDecade.set(decade, [...(byDecade.get(decade) ?? []), title.rating!]);
  }
  const best = [...byDecade.entries()]
    .filter(([, ratings]) => ratings.length >= DECADE_MIN_RATED)
    .sort((a, b) => mean(b[1]) - mean(a[1]))[0];
  if (!best || byDecade.size < 2) return null;
  const [decade, ratings] = best;
  const label = decade >= 2000 ? `Los años ${decade}` : `Los ${String(decade).slice(2)}`;
  return {
    key: `decade:${decade}`,
    name: `${label}`,
    evidence: `Tu década mejor calificada: ${stars(mean(ratings))} en promedio en ${plural(ratings.length, "título", "títulos")}.`,
  };
};

type Counts = { size: number; values: Map<string, { count: number; watched: number; saved: number; maxRating: number }>; genreNames: Map<number, string> };

/** Per dimension value: how many titles, watched, saved, best rating (stars or a game answer). */
const countValues = (library: readonly TonightTitle[]): Counts => {
  const values = new Map<string, { count: number; watched: number; saved: number; maxRating: number }>();
  const genreNames = new Map<number, string>();
  let size = 0;
  for (const title of library) {
    const watched = title.watchedAt != null;
    if (!watched && !isSaved(title)) continue;
    size += 1;
    const keys = [`kind:${title.kind}`];
    if (title.originalLanguage) keys.push(`lang:${title.originalLanguage}`);
    const ids = new Set(title.genres.map((genre) => genre.id));
    if ((ids.has(16) && ids.has(10751)) || ids.has(10762)) keys.push("anim");
    for (const genre of title.genres) {
      keys.push(`genre:${genre.id}`);
      genreNames.set(genre.id, genre.name);
    }
    for (const key of keys) {
      const entry = values.get(key) ?? { count: 0, watched: 0, saved: 0, maxRating: 0 };
      entry.count += 1;
      if (watched) entry.watched += 1;
      else entry.saved += 1;
      if (watched && title.rating != null) entry.maxRating = Math.max(entry.maxRating, title.rating);
      values.set(key, entry);
    }
  }
  return { size, values, genreNames };
};

const neverEvidence = (counts: Counts, key: string | null) => {
  const count = key ? (counts.values.get(key)?.count ?? 0) : 0;
  if (count === 0) return `Ninguno en los ${counts.size} títulos que viste o guardaste.`;
  return `${count} de los ${counts.size} títulos que viste o guardaste.`;
};

/** Filmia's proposals: values the person (almost) never watches or saves, with nothing rated ≥ 8. */
export const proposeNever = (library: readonly TonightTitle[]): Array<Pick<NeverEntry, "type" | "value">> => {
  const counts = countValues(library);
  if (counts.size < PROPOSE_MIN_LIBRARY) return [];
  const candidates = [
    "anim",
    "kind:SERIES",
    "kind:MOVIE",
    ...PROPOSABLE_LANGUAGES.map((lang) => `lang:${lang}`),
    ...Object.keys(GENRE_LABELS).map((id) => `genre:${id}`),
  ];
  let languages = 0;
  return candidates.flatMap((key) => {
    const entry = counts.values.get(key);
    const rare = (entry?.count ?? 0) / counts.size <= PROPOSE_MAX_SHARE && (entry?.maxRating ?? 0) < 8;
    const parsed = rare ? entryOfDimensionKey(key) : null;
    if (!parsed) return [];
    if (parsed.type === "lang" && ++languages > PROPOSE_MAX_LANGUAGES) return [];
    return [parsed];
  });
};

const neverLines = (library: readonly TonightTitle[], neverList: readonly NeverEntry[]): NeverLine[] => {
  const counts = countValues(library);
  const known = new Map(neverList.map((entry) => [entryKey(entry), entry]));
  const lines: NeverLine[] = [];
  for (const entry of neverList) {
    if (entry.state === "rejected") continue;
    lines.push({
      entry: { type: entry.type, value: entry.value },
      key: entryKey(entry),
      name: entryLabel(entry, counts.genreNames),
      evidence: entry.source === "person" ? "Lo pediste tú." : neverEvidence(counts, dimensionKeyOf(entry)),
      state: entry.state,
      source: entry.source,
    });
  }
  for (const entry of proposeNever(library)) {
    if (known.has(entryKey(entry))) continue;
    lines.push({
      entry,
      key: entryKey(entry),
      name: entryLabel(entry, counts.genreNames),
      evidence: neverEvidence(counts, dimensionKeyOf(entry)),
      state: "proposed",
      source: "filmia",
    });
  }
  // Confirmed first, then proposals.
  return lines.sort((a, b) => (a.state === b.state ? 0 : a.state === "confirmed" ? -1 : 1));
};

const exploreLines = (library: readonly TonightTitle[]): GustoLine[] => {
  const counts = countValues(library);
  return [...counts.values.entries()]
    .filter(([key, entry]) => key !== "kind:MOVIE" && entry.saved >= EXPLORE_MIN_SAVED && entry.saved > 2 * entry.watched)
    .sort((a, b) => b[1].saved - a[1].saved)
    .flatMap(([key, entry]) => {
      const parsed = entryOfDimensionKey(key);
      if (!parsed) return [];
      return [
        {
          key: `explore:${key}`,
          name: entryLabel(parsed, counts.genreNames),
          evidence: `Guardaste ${entry.saved} y viste ${entry.watched}.`,
        },
      ];
    });
};

export const rulesToneOf = (title: TonightTitle) => scoreToneRules({ genres: title.genres, keywords: title.keywords });

/** «Tu gusto» from rules. */
export const buildRulesPortrait = (input: GustoInput): GustoView => {
  const toneOf = input.toneOf ?? rulesToneOf;
  const corrected = correctedKeys(input.corrections);
  const keep = (section: "tuyo" | "explorar") => (line: GustoLine) => !corrected.has(`${section}/${line.key}`);
  const decade = decadeLine(input.library);
  const tuyo = [...directorLines(input.library), ...moodLines(input.library, toneOf), ...(decade ? [decade] : [])].filter(
    keep("tuyo"),
  );
  return {
    size: countValues(input.library).size,
    source: "rules",
    tuyo,
    nunca: neverLines(input.library, input.neverList),
    explorar: exploreLines(input.library).filter(keep("explorar")),
  };
};

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * «Quieres explorar» never repeats what «Lo tuyo» already says: neither the same line nor a genre
 * named in one of its moods («Para llorar: drama y romance» leaves «Drama» out).
 */
export const withoutRepeats = (view: GustoView): GustoView => {
  const keys = new Set(view.tuyo.map((line) => `explore:${line.key}`));
  const said = view.tuyo.map((line) => ` ${plain(line.name).replace(/[^\p{L}\p{N}]+/gu, " ")} `);
  return {
    ...view,
    explorar: view.explorar.filter((line) => {
      const name = plain(line.name).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      return !keys.has(line.key) && !said.some((text) => text.includes(` ${name} `));
    }),
  };
};

/** Whether a liked-or-saved title counts toward the portrait at all (shared with FIL-I64-3). */
export const isLikedOrSaved = (title: TonightTitle) =>
  isSaved(title) ||
  (title.watchedAt != null && ((title.rating ?? 0) >= 7 || title.listSlugs.includes(FAVORITAS_SLUG)));
