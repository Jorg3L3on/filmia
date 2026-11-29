import type { Platform, TitleKind } from "@/db/schema";
import { primaryAvailabilityPlatform, titleAvailableOnUserPlatforms } from "@/lib/streaming-platforms";
import {
  affinityFor,
  affinityScore,
  filmAsTitle,
  type AffinityLevel,
  type AffinityScorer,
} from "@/lib/tonight/affinity";
import { cosine, itemVector, type FeatureVector } from "@/lib/tonight/features";
import type { TonightGenre, TonightKeyword, TonightPerson } from "@/lib/tonight/types";
import { TONE_BAR } from "@/lib/tone/antojo-tone";
import { neverChipFor, paraTiAffinity, paraTiScore, type NeverChip, type ParaTiTaste } from "@/lib/para-ti/taste";
import { DAMP_FACTOR } from "@/lib/para-ti/memory";
import type { ToneAxis, ToneProfile } from "@/lib/tone/rules";
import type { WatchProvidersMxData } from "@/lib/watch-providers";

/**
 * Para ti's reading (FIL-I60-3), pure: a pool of candidates in, the person's ranked titles out.
 * Excludes what they own or dismissed, applies kind / era / runtime / platform filters, and
 * orders by taste (the Afinidad scorer) blended with quality, or by quality alone at cold start.
 * The order is stable for the same input within a day and moves a little from day to day.
 */

export type ParaTiCandidate = {
  catalogId: string;
  tmdbId: number;
  kind: TitleKind;
  name: string;
  year: number | null;
  posterPath: string | null;
  posterAmbient: string | null;
  runtimeMinutes: number | null;
  imdbRating: number | null;
  imdbVotes: number | null;
  rtScore: number | null;
  /** TMDB's average and votes (pool payload), quality before OMDb has seen it. */
  voteAverage: number | null;
  voteCount: number;
  /** Rank in its pool (0 first): TMDB's popularity order, a small prior. */
  poolRank: number;
  genres: readonly TonightGenre[];
  keywords: readonly TonightKeyword[];
  people: readonly TonightPerson[];
  originalLanguage: string | null;
  providers: WatchProvidersMxData | null;
  availableSince: Date | null;
  /** How it feels (FIL-I62): Claude's reading when there is one, else the free rules reader. */
  tone: ToneProfile;
  /** Set on the person's own candidates (FIL-I64-4): where it came from, for the reason line. */
  source?: "recs" | "director" | "claude";
  vein?: string | null;
  seed?: string | null;
};

export const ERAS = [
  { id: "2020s", label: "2020s", from: 2020, to: 2029 },
  { id: "2010s", label: "2010s", from: 2010, to: 2019 },
  { id: "2000s", label: "2000s", from: 2000, to: 2009 },
  { id: "1990s", label: "90s", from: 1990, to: 1999 },
  { id: "clasicos", label: "Clásicos", from: 0, to: 1989 },
] as const;
export type EraId = (typeof ERAS)[number]["id"];

/** Runtime ceilings the filter offers, minutes. */
export const RUNTIMES = [90, 120] as const;
export type RuntimeCeiling = (typeof RUNTIMES)[number];

export type ParaTiFilters = {
  kind: TitleKind | null;
  era: EraId | null;
  maxRuntime: RuntimeCeiling | null;
  /** Only titles included on one of the user's platforms (default on). */
  onlyMine: boolean;
  /** Only the person's candidates of one portrait vein (FIL-I64-4, «Más de …»). */
  vein?: string | null;
};

export const DEFAULT_FILTERS: ParaTiFilters = { kind: null, era: null, maxRuntime: null, onlyMine: true, vein: null };

export type ParaTiAffinity = { level: AffinityLevel; label: string; lowConfidence: boolean };

/** What a spine and the centred card need. */
export type ParaTiTitle = {
  catalogId: string;
  tmdbId: number;
  kind: TitleKind;
  name: string;
  year: number | null;
  posterPath: string | null;
  posterAmbient: string | null;
  runtimeMinutes: number | null;
  imdbRating: number | null;
  rtScore: number | null;
  /** Where it streams: the user's platform first, else the first known one. */
  platform: Platform | null;
  affinity: ParaTiAffinity | null;
  reason: string | null;
  /** «No veo …» after «No me interesa» (FIL-I64-6), when something about it is rare for the person. */
  neverChip?: NeverChip | null;
  /** The portrait vein it came from (FIL-I64-4), for «No este tipo» and the mazo's memory. */
  vein?: string | null;
};

export type RankContext = {
  /** Catalog ids the user owns (watched, Quiero ver, dropped, any list) or dismissed. */
  excluded: ReadonlySet<string>;
  userPlatforms: readonly Platform[];
  filters: ParaTiFilters;
  /** Null at cold start (fewer than AFFINITY_MIN_RATED rated watches). */
  scorer: AffinityScorer | null;
  /**
   * Para ti's own reading of the person (FIL-I64-1): saves, never-watched territory, moods. When
   * present it orders and labels instead of the plain scorer (which then only serves legacy paths).
   */
  taste?: ParaTiTaste | null;
  /** Veins the person keeps passing (FIL-I64-6): their candidates weigh DAMP_FACTOR less. */
  dampedVeins?: ReadonlySet<string>;
  /** Stable within a day: user id + date. */
  seed: string;
  limit?: number;
  /**
   * The mood an antojo deals by (FIL-I62-1): only titles at or above its bar are shown, and the
   * tone weighs in the order. Absent for antojos that are not a feeling and for the opening shelves.
   */
  toneAxis?: ToneAxis | null;
};

export const PARA_TI_LIMIT = 40;

/** FNV-1a of a string, as a number in [0, 1). */
export const unitHash = (value: string) => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 0x1_0000_0000;
};

/** Daily seed: the same order all day for a person, a slightly different one tomorrow. */
export const dailySeed = (userId: string, now: Date) =>
  `${userId}:${now.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })}`;

/**
 * Quality on 0–1: IMDb when OMDb has a solid read, else TMDB's average shrunk toward 6.6 by
 * its votes (300 votes weigh as much as the prior), mapped 5.5 → 0 and 9 → 1.
 */
export const qualityOf = (candidate: Pick<ParaTiCandidate, "imdbRating" | "imdbVotes" | "voteAverage" | "voteCount">) => {
  const prior = 6.6;
  let value: number | null = null;
  if (candidate.imdbRating != null && (candidate.imdbVotes ?? 0) >= 1000) {
    value = candidate.imdbRating;
  } else if (candidate.voteAverage != null) {
    const votes = Math.max(0, candidate.voteCount);
    value = (candidate.voteAverage * votes + prior * 300) / (votes + 300);
  }
  if (value == null) return 0.3;
  return Math.min(1, Math.max(0, (value - 5.5) / 3.5));
};

const eraOf = (id: EraId | null) => (id ? ERAS.find((era) => era.id === id) ?? null : null);

/** Platform availability per candidate and platform set: the filter counts ask it a dozen times per title. */
const availability = new WeakMap<ParaTiCandidate, { key: string; value: boolean }>();
const availableOnMine = (candidate: ParaTiCandidate, userPlatforms: readonly Platform[]) => {
  const key = userPlatforms.join(",");
  const known = availability.get(candidate);
  if (known && known.key === key) return known.value;
  const value = titleAvailableOnUserPlatforms(candidate.providers, userPlatforms);
  availability.set(candidate, { key, value });
  return value;
};

/** Whether a candidate passes the kind, era, runtime and platform filters. */
export const passesFilters = (
  candidate: ParaTiCandidate,
  filters: ParaTiFilters,
  userPlatforms: readonly Platform[],
) => {
  if (filters.kind && candidate.kind !== filters.kind) return false;
  if (filters.vein && candidate.vein !== filters.vein) return false;
  const era = eraOf(filters.era);
  if (era && (candidate.year == null || candidate.year < era.from || candidate.year > era.to)) return false;
  if (filters.maxRuntime != null && (candidate.runtimeMinutes == null || candidate.runtimeMinutes > filters.maxRuntime)) {
    return false;
  }
  // With no platforms saved the switch cannot apply: everything shows and the page says why.
  if (filters.onlyMine && userPlatforms.length > 0 && !availableOnMine(candidate, userPlatforms)) {
    return false;
  }
  return true;
};

/** A candidate as the engine's title and its feature vector, kept per candidate object (cached rows reuse them). */
const shapes = new WeakMap<ParaTiCandidate, { title: ReturnType<typeof filmAsTitle>; vector: FeatureVector }>();
const shapeOf = (candidate: ParaTiCandidate) => {
  let shape = shapes.get(candidate);
  if (!shape) {
    const title = asTitle(candidate);
    shape = { title, vector: itemVector(title) };
    shapes.set(candidate, shape);
  }
  return shape;
};

const asTitle = (candidate: ParaTiCandidate) =>
  filmAsTitle({
    id: candidate.catalogId,
    name: candidate.name,
    kind: candidate.kind,
    year: candidate.year,
    imdbRating: candidate.imdbRating,
    imdbVotes: candidate.imdbVotes,
    genres: [...candidate.genres],
    keywords: [...candidate.keywords],
    people: [...candidate.people],
    originalLanguage: candidate.originalLanguage,
  });

/** One line under the card: the strongest personal reason, else what makes it good. */
const qualityReason = (candidate: ParaTiCandidate) => {
  if (candidate.imdbRating != null) return `IMDb ${candidate.imdbRating.toFixed(1)}`;
  if (candidate.rtScore != null) return `${candidate.rtScore}% en Rotten Tomatoes`;
  if (candidate.voteAverage != null && candidate.voteCount >= 50) {
    return `${candidate.voteAverage.toFixed(1)} en TMDB`;
  }
  return null;
};

export const toParaTiTitle = (
  candidate: ParaTiCandidate,
  userPlatforms: readonly Platform[],
  scorer: AffinityScorer | null,
  taste: ParaTiTaste | null = null,
  toneAxis: ToneAxis | null = null,
): ParaTiTitle => {
  let affinity: ParaTiAffinity | null = null;
  let reason: string | null = null;
  const hasFeatures = candidate.genres.length + candidate.keywords.length + candidate.people.length > 0;
  if (taste && hasFeatures) {
    const result = paraTiAffinity(taste, asTitle(candidate), toneAxis);
    affinity = { level: result.level, label: result.label, lowConfidence: result.lowConfidence };
    reason = result.reason;
  } else if (scorer && hasFeatures) {
    const result = affinityFor(scorer, asTitle(candidate));
    affinity = { level: result.level, label: result.label, lowConfidence: result.lowConfidence };
    reason = result.reasons.find((item) => item.personal)?.text ?? null;
  }
  // Found for this person (FIL-I64-4): say where it came from, unless it is outside their zone.
  if (candidate.seed && affinity?.level !== "baja") {
    if (candidate.source === "recs") reason = `Porque te gustó ${candidate.seed}`;
    else if (candidate.source === "director") reason = `De ${candidate.seed}, que calificas alto`;
  }
  return {
    catalogId: candidate.catalogId,
    tmdbId: candidate.tmdbId,
    kind: candidate.kind,
    name: candidate.name,
    year: candidate.year,
    posterPath: candidate.posterPath,
    posterAmbient: candidate.posterAmbient,
    runtimeMinutes: candidate.runtimeMinutes,
    imdbRating: candidate.imdbRating,
    rtScore: candidate.rtScore,
    platform: primaryAvailabilityPlatform(candidate.providers?.flatrate, null, userPlatforms),
    affinity,
    reason: reason ?? qualityReason(candidate),
    neverChip: taste ? neverChipFor(taste.dims, candidate) : null,
    vein: candidate.vein ?? null,
  };
};

/**
 * Score for the order: taste and quality with a scorer, quality alone without, plus daily jitter.
 * Popularity no longer orders a personal deck (FIL-I64-1: the pool-rank prior is gone). In a toned
 * antojo (FIL-I62-1) how strongly it delivers the mood weighs too.
 */
export const scoreCandidate = (
  candidate: ParaTiCandidate,
  scorer: AffinityScorer | null,
  seed: string,
  toneAxis: ToneAxis | null = null,
  taste: ParaTiTaste | null = null,
) => {
  const quality = qualityOf(candidate);
  const jitter = (unitHash(`${seed}:${candidate.catalogId}`) - 0.5) * 0.06;
  const tone = toneAxis ? candidate.tone[toneAxis] / 100 : 0;
  const hasFeatures = candidate.genres.length + candidate.keywords.length + candidate.people.length > 0;
  if ((taste || scorer) && hasFeatures) {
    const shape = shapeOf(candidate);
    const fit = taste
      ? paraTiScore(taste, shape.title, toneAxis, shape.vector).normalized
      : affinityScore(scorer!, shape.title).normalized;
    return toneAxis ? 0.5 * fit + 0.25 * quality + 0.25 * tone + jitter : 0.65 * fit + 0.35 * quality + jitter;
  }
  return toneAxis ? 0.6 * quality + 0.4 * tone + jitter : quality + jitter;
};

/** Unique by catalog id: the person's own candidate (with its source and vein) wins, else the best pool rank. */
export const dedupeCandidates = (candidates: readonly ParaTiCandidate[]) => {
  const best = new Map<string, ParaTiCandidate>();
  for (const candidate of candidates) {
    const known = best.get(candidate.catalogId);
    if (!known || (candidate.source && !known.source) || (!known.source === !candidate.source && candidate.poolRank < known.poolRank)) {
      best.set(candidate.catalogId, candidate);
    }
  }
  return [...best.values()];
};

/** What a person can be shown at all: deduped, with a poster, not owned or dismissed. */
export const eligibleCandidates = (
  candidates: readonly ParaTiCandidate[],
  context: Pick<RankContext, "excluded" | "toneAxis">,
) => {
  const axis = context.toneAxis;
  return dedupeCandidates(candidates).filter(
    (candidate) =>
      candidate.posterPath &&
      !context.excluded.has(candidate.catalogId) &&
      (!axis || candidate.tone[axis] >= TONE_BAR[axis]),
  );
};

/**
 * How many titles each filter option would leave, one facet at a time with the others held
 * (FIL-I61-1): the counts beside every option of the «Filtros» sheet. `total` is the current match.
 */
export type FilterCounts = {
  total: number;
  kind: { all: number; MOVIE: number; SERIES: number };
  era: Record<"all" | EraId, number>;
  runtime: { all: number; 90: number; 120: number };
  onlyMine: { on: number; off: number };
};

export const countFilterOptions = (
  candidates: readonly ParaTiCandidate[],
  context: Pick<RankContext, "excluded" | "userPlatforms" | "filters" | "toneAxis">,
): FilterCounts => {
  const pool = eligibleCandidates(candidates, context);
  const current = context.filters;
  const count = (change: Partial<ParaTiFilters>) => {
    const filters = { ...current, ...change };
    let matches = 0;
    for (const candidate of pool) {
      if (passesFilters(candidate, filters, context.userPlatforms)) matches += 1;
    }
    return matches;
  };
  const era = { all: count({ era: null }) } as FilterCounts["era"];
  for (const item of ERAS) era[item.id] = count({ era: item.id });
  return {
    total: count({}),
    kind: { all: count({ kind: null }), MOVIE: count({ kind: "MOVIE" }), SERIES: count({ kind: "SERIES" }) },
    era,
    runtime: { all: count({ maxRuntime: null }), 90: count({ maxRuntime: 90 }), 120: count({ maxRuntime: 120 }) },
    onlyMine: { on: count({ onlyMine: true }), off: count({ onlyMine: false }) },
  };
};

/** Under this many matches the screen offers one-tap fixes (FIL-I61-3). */
export const FEW_RESULTS = 12;

export type Relaxation = { key: "mine" | "era" | "runtime" | "kind"; gain: number; filters: ParaTiFilters };

/**
 * The filters a person could drop and how many titles each adds (FIL-I61-3), best first; drops
 * that add nothing are left out. «Solo mis plataformas» only counts when they saved platforms.
 */
export const relaxations = (filters: ParaTiFilters, counts: FilterCounts, noPlatforms: boolean): Relaxation[] => {
  const options: Relaxation[] = [];
  if (filters.onlyMine && !noPlatforms) {
    options.push({ key: "mine", gain: counts.onlyMine.off - counts.total, filters: { ...filters, onlyMine: false } });
  }
  if (filters.era) options.push({ key: "era", gain: counts.era.all - counts.total, filters: { ...filters, era: null } });
  if (filters.maxRuntime) {
    options.push({ key: "runtime", gain: counts.runtime.all - counts.total, filters: { ...filters, maxRuntime: null } });
  }
  if (filters.kind) options.push({ key: "kind", gain: counts.kind.all - counts.total, filters: { ...filters, kind: null } });
  return options.filter((option) => option.gain > 0).sort((a, b) => b.gain - a.gain);
};

/** A pool's candidates for one person: eligible, through the filters, best first (no card built yet). */
export const scoredCandidates = (candidates: readonly ParaTiCandidate[], context: RankContext): ParaTiCandidate[] =>
  eligibleCandidates(candidates, context)
    .filter((candidate) => passesFilters(candidate, context.filters, context.userPlatforms))
    .map((candidate) => {
      const score = scoreCandidate(candidate, context.scorer, context.seed, context.toneAxis ?? null, context.taste ?? null);
      return { candidate, score: candidate.vein && context.dampedVeins?.has(candidate.vein) ? score * DAMP_FACTOR : score };
    })
    .sort((a, b) => b.score - a.score || a.candidate.catalogId.localeCompare(b.candidate.catalogId))
    .map(({ candidate }) => candidate);

/** The card of a candidate for this person. */
export const cardOf = (candidate: ParaTiCandidate, context: RankContext) =>
  toParaTiTitle(candidate, context.userPlatforms, context.scorer, context.taste ?? null, context.toneAxis ?? null);

/** The ranked titles of a pool for one person. */
export const rankParaTi = (candidates: readonly ParaTiCandidate[], context: RankContext): ParaTiTitle[] => {
  const limit = context.limit ?? PARA_TI_LIMIT;
  return scoredCandidates(candidates, context)
    .slice(0, limit)
    .map((candidate) => cardOf(candidate, context));
};

/** Candidates ordered by likeness to one title (the anchor of «Porque te gustó…»). */
export const rankByLikeness = (
  candidates: readonly ParaTiCandidate[],
  anchor: FeatureVector,
  related: ReadonlySet<number>,
  context: RankContext,
): ParaTiTitle[] => {
  const limit = context.limit ?? PARA_TI_LIMIT;
  return dedupeCandidates(candidates)
    .filter((candidate) => candidate.posterPath && !context.excluded.has(candidate.catalogId))
    .filter((candidate) => passesFilters(candidate, context.filters, context.userPlatforms))
    .map((candidate) => {
      const likeness = cosine(anchor, shapeOf(candidate).vector);
      // TMDB's own «recommendations» for the anchor lead; content likeness orders the rest.
      const score = likeness + (related.has(candidate.tmdbId) ? 1 : 0) + 0.15 * qualityOf(candidate);
      return { candidate, score };
    })
    .filter(({ candidate, score }) => related.has(candidate.tmdbId) || score > 0.2)
    .sort((a, b) => b.score - a.score || a.candidate.catalogId.localeCompare(b.candidate.catalogId))
    .slice(0, limit)
    .map(({ candidate }) => toParaTiTitle(candidate, context.userPlatforms, context.scorer, context.taste ?? null));
};

// ── URL state ────────────────────────────────────────────────────────────────────────

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Filters from `?tipo=pelicula|serie&epoca=2010s&duracion=90&todas=1`. */
export const parseFilters = (params: Record<string, string | string[] | undefined>): ParaTiFilters => {
  const tipo = one(params.tipo);
  const era = one(params.epoca);
  const runtime = Number(one(params.duracion));
  const vein = one(params.vena);
  return {
    kind: tipo === "pelicula" ? "MOVIE" : tipo === "serie" ? "SERIES" : null,
    era: ERAS.some((item) => item.id === era) ? (era as EraId) : null,
    maxRuntime: (RUNTIMES as readonly number[]).includes(runtime) ? (runtime as RuntimeCeiling) : null,
    onlyMine: one(params.todas) !== "1",
    vein: vein && /^[a-z0-9-]{1,40}$/.test(vein) ? vein : null,
  };
};

/** The query string of filters (defaults left out), for links and `router.replace`. */
export const filtersToParams = (filters: ParaTiFilters): Record<string, string> => {
  const params: Record<string, string> = {};
  if (filters.kind) params.tipo = filters.kind === "MOVIE" ? "pelicula" : "serie";
  if (filters.era) params.epoca = filters.era;
  if (filters.maxRuntime) params.duracion = String(filters.maxRuntime);
  if (!filters.onlyMine) params.todas = "1";
  if (filters.vein) params.vena = filters.vein;
  return params;
};
