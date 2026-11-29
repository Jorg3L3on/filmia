import { correctedKeys, type Correction } from "@/lib/gusto/corrections";
import { entryKey, entryLabel, validEntry, type NeverEntry } from "@/lib/gusto/never-list";
import type { GustoLine, GustoView, NeverLine } from "@/lib/gusto/rules-portrait";
import type { ToneAxis } from "@/lib/tone/rules";

/**
 * The taste portrait (FIL-I64-3), pure: its stored shape, how a Claude answer is read into it and
 * how «Tu gusto» shows it. Anything Claude names that is not in the person's own library, not a
 * valid never-list entry, or that the person corrected is dropped before it is stored.
 */

export const PORTRAIT_MOODS = ["reir", "llorar", "miedo", "adrenalina", "pensar"] as const;
export type PortraitMood = (typeof PORTRAIT_MOODS)[number];

export const MOOD_AXIS: Record<PortraitMood, ToneAxis> = {
  reir: "laugh",
  llorar: "cry",
  miedo: "fear",
  adrenalina: "adrenaline",
  pensar: "think",
};

export type Vein = {
  id: string;
  name: string;
  description: string;
  anchors: string[];
  features: { genres: number[]; directors: string[]; decades: number[]; tone: ToneAxis | null };
};

export type MoodReading = {
  reading: string;
  /** Hints the ranker reads: `genre:35`, `laugh:satira`, `anim`, `kind:SERIES`, `lang:ko`. */
  prefer: string[];
  avoid: string[];
};

export type Portrait = {
  veins: Vein[];
  moods: Partial<Record<PortraitMood, MoodReading>>;
  never: Array<Pick<NeverEntry, "type" | "value"> & { evidence: string }>;
  explore: Array<{ id: string; name: string; evidence: string; genres: number[] }>;
};

export const LIMITS = {
  veinsMin: 5,
  veinsMax: 8,
  veinName: 40,
  veinDescription: 140,
  anchorsMin: 2,
  anchorsMax: 5,
  moodReading: 140,
  neverEvidence: 120,
  exploreMax: 6,
  exploreName: 60,
  exploreEvidence: 140,
} as const;

const AXES: readonly ToneAxis[] = ["laugh", "cry", "fear", "adrenaline", "think"];
const HINT = /^(genre:\d{1,6}|laugh:[a-z]{3,12}|anim|kind:(SERIES|MOVIE)|lang:[a-z]{2})$/;

const str = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const ints = (value: unknown, limit = 12) =>
  Array.isArray(value) ? value.filter((item): item is number => Number.isInteger(item) && item > 0 && item < 10_000_000).slice(0, limit) : [];
const strings = (value: unknown, max: number, limit: number) =>
  Array.isArray(value) ? value.flatMap((item) => (typeof item === "string" && item.trim() ? [item.trim().slice(0, max)] : [])).slice(0, limit) : [];
const slug = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

export const normalizeName = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export type ReadContext = {
  /** Every title name the library holds (Spanish and original), any case. */
  libraryNames: ReadonlyArray<string>;
  corrections: readonly Correction[];
  /** The person's never-list: rejected entries are never proposed back. */
  neverList: readonly NeverEntry[];
};

export type ReadResult = { ok: true; portrait: Portrait; dropped: { anchors: number; never: number; lines: number } } | { ok: false; reason: string };

/**
 * Read Claude's answer into a portrait. Invalid shape (too few veins, missing moods) = not ok, and
 * the stored portrait stays. Anchors not in the library, invalid or rejected never entries and
 * corrected lines are dropped and counted.
 */
export const readPortraitAnswer = (raw: unknown, context: ReadContext): ReadResult => {
  if (!raw || typeof raw !== "object") return { ok: false, reason: "not an object" };
  const answer = raw as Record<string, unknown>;
  const library = new Map(context.libraryNames.map((name) => [normalizeName(name), name]));
  // FIL-58: anyone with a title may get a portrait, so a short library asks for less (each title
  // counts twice here when its original name differs, hence the generous thresholds).
  const anchorsMin = library.size >= 4 ? LIMITS.anchorsMin : 1;
  const veinsNeeded = library.size >= 12 ? 3 : 1;
  const corrected = correctedKeys(context.corrections);
  const rejected = new Set(context.neverList.filter((entry) => entry.state === "rejected").map(entryKey));
  const dropped = { anchors: 0, never: 0, lines: 0 };

  const veins: Vein[] = [];
  // Veins Claude wrote well, the corrected ones included: a person who corrected many still gets a portrait.
  let wellFormed = 0;
  for (const item of Array.isArray(answer.veins) ? answer.veins : []) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const name = str(record.name, LIMITS.veinName);
    const description = str(record.description, LIMITS.veinDescription);
    if (!name || !description) continue;
    const id = slug(str(record.id, 40) || name) || `vena-${veins.length + 1}`;
    if (corrected.has(`tuyo/vena:${id}`)) {
      wellFormed += 1;
      dropped.lines += 1;
      continue;
    }
    const anchors: string[] = [];
    for (const anchor of strings(record.anchors, 120, 10)) {
      const known = library.get(normalizeName(anchor));
      if (known) {
        if (!anchors.includes(known)) anchors.push(known);
      } else {
        dropped.anchors += 1;
      }
    }
    if (anchors.length < anchorsMin) {
      dropped.lines += 1;
      continue;
    }
    wellFormed += 1;
    const features = (record.features ?? {}) as Record<string, unknown>;
    const tone = typeof features.tone === "string" && (AXES as readonly string[]).includes(features.tone) ? (features.tone as ToneAxis) : null;
    veins.push({
      id,
      name,
      description,
      anchors: anchors.slice(0, LIMITS.anchorsMax),
      features: {
        genres: ints(features.genres),
        directors: strings(features.directors, 80, 8),
        decades: ints(features.decades, 6).filter((decade) => decade >= 1900 && decade <= 2100 && decade % 10 === 0),
        tone,
      },
    });
  }
  if (wellFormed < veinsNeeded || veins.length === 0) return { ok: false, reason: `only ${wellFormed} valid veins` };

  const moods: Portrait["moods"] = {};
  const rawMoods = (answer.moods ?? {}) as Record<string, unknown>;
  for (const mood of PORTRAIT_MOODS) {
    const record = rawMoods[mood] as Record<string, unknown> | undefined;
    if (!record || typeof record !== "object") continue;
    const reading = str(record.reading, LIMITS.moodReading);
    if (!reading) continue;
    moods[mood] = {
      reading,
      prefer: strings(record.prefer, 20, 8).filter((hint) => HINT.test(hint)),
      avoid: strings(record.avoid, 20, 8).filter((hint) => HINT.test(hint)),
    };
  }
  if (Object.keys(moods).length < 3) return { ok: false, reason: "moods missing" };

  const never: Portrait["never"] = [];
  for (const item of Array.isArray(answer.never) ? answer.never : []) {
    const record = (item ?? {}) as Record<string, unknown>;
    const entry = validEntry(record.type, typeof record.value === "number" ? String(record.value) : record.value);
    const evidence = str(record.evidence, LIMITS.neverEvidence);
    if (!entry || !evidence || rejected.has(entryKey(entry)) || corrected.has(`nunca/${entryKey(entry)}`)) {
      dropped.never += 1;
      continue;
    }
    if (!never.some((known) => entryKey(known) === entryKey(entry))) never.push({ ...entry, evidence });
  }

  const explore: Portrait["explore"] = [];
  for (const item of Array.isArray(answer.explore) ? answer.explore : []) {
    const record = (item ?? {}) as Record<string, unknown>;
    const name = str(record.name, LIMITS.exploreName);
    const evidence = str(record.evidence, LIMITS.exploreEvidence);
    if (!name || !evidence) continue;
    const id = slug(name);
    if (corrected.has(`explorar/explore:ai:${id}`)) {
      dropped.lines += 1;
      continue;
    }
    const features = (record.features ?? {}) as Record<string, unknown>;
    explore.push({ id, name, evidence, genres: ints(features.genres) });
    if (explore.length >= LIMITS.exploreMax) break;
  }

  return { ok: true, portrait: { veins: veins.slice(0, LIMITS.veinsMax), moods, never, explore }, dropped };
};

/** The stored jsonb back into a portrait (already validated when written); null when unusable. */
export const parsePortrait = (raw: unknown): Portrait | null => {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Partial<Portrait>;
  if (!Array.isArray(record.veins) || record.veins.length === 0 || !record.moods || typeof record.moods !== "object") return null;
  return {
    veins: record.veins,
    moods: record.moods,
    never: Array.isArray(record.never) ? record.never : [],
    explore: Array.isArray(record.explore) ? record.explore : [],
  };
};

/**
 * «Tu gusto» from Claude's portrait: its veins in «Lo tuyo», its never proposals added to «Casi
 * nunca» (the person's own list and the rules' proposals stay), its territories in «Quieres
 * explorar». A line the person corrected is never shown, even if an older portrait still has it.
 */
export const aiPortraitView = (portrait: Portrait, rules: GustoView, corrections: readonly Correction[]): GustoView => {
  const corrected = correctedKeys(corrections);
  const tuyo: GustoLine[] = portrait.veins
    .map((vein) => ({
      key: `vena:${vein.id}`,
      name: vein.name,
      evidence: `${vein.description} Como ${vein.anchors.slice(0, 3).join(", ")}.`,
    }))
    .filter((line) => !corrected.has(`tuyo/${line.key}`));
  const known = new Set(rules.nunca.map((line) => line.key));
  const extra: NeverLine[] = portrait.never
    .filter((entry) => !known.has(entryKey(entry)) && !corrected.has(`nunca/${entryKey(entry)}`))
    .map((entry) => ({
      entry: { type: entry.type, value: entry.value },
      key: entryKey(entry),
      name: entryLabel(entry),
      evidence: entry.evidence,
      state: "proposed" as const,
      source: "filmia" as const,
    }));
  const explorar: GustoLine[] = portrait.explore
    .map((item) => ({ key: `explore:ai:${item.id}`, name: item.name, evidence: item.evidence }))
    .filter((line) => !corrected.has(`explorar/${line.key}`));
  return {
    size: rules.size,
    source: "ai",
    tuyo: tuyo.length > 0 ? tuyo : rules.tuyo,
    nunca: [...rules.nunca, ...extra],
    explorar: explorar.length > 0 ? explorar : rules.explorar,
  };
};

/** The ranker's hints for one toned antojo (FIL-I64-3): genre ids to prefer and to avoid. */
export const moodHintsOf = (portrait: Portrait | null) => {
  const hints: Partial<Record<ToneAxis, { prefer: Set<number>; avoid: Set<number> }>> = {};
  if (!portrait) return hints;
  for (const mood of PORTRAIT_MOODS) {
    const reading = portrait.moods[mood];
    if (!reading) continue;
    const genreIds = (list: string[]) =>
      new Set(list.flatMap((hint) => (hint.startsWith("genre:") ? [Number(hint.slice(6))] : hint === "anim" ? [16] : [])));
    hints[MOOD_AXIS[mood]] = { prefer: genreIds(reading.prefer), avoid: genreIds(reading.avoid) };
  }
  return hints;
};
