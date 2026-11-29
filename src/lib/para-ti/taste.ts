import { FAVORITAS_SLUG } from "@/lib/list-slugs";
import {
  AFFINITY_LABEL,
  affinityFor,
  buildAffinityScorer,
  featureCoverage,
  CONFIDENT_COVERAGE,
  CONFIDENT_RATED,
  LOW_CONFIDENCE,
  type AffinityLevel,
  type AffinityScorer,
} from "@/lib/tonight/affinity";
import { addScaled, cosine, freezeVector, itemVector, type FeatureVector } from "@/lib/tonight/features";
import { RECENCY_HALF_LIFE_MONTHS, watchWeight } from "@/lib/tonight/profile";
import type { TonightEvent, TonightTitle } from "@/lib/tonight/types";
import { TONE_BAR } from "@/lib/tone/antojo-tone";
import { scoreToneRules, type ToneAxis, type ToneProfile } from "@/lib/tone/rules";
import { languageName } from "@/lib/watchlist-chips";
import {
  DIMENSION_FLOOR,
  DIMENSION_SLOPE,
  MOOD_LIKED_MIN,
  MOOD_AVOID_FACTOR,
  MOOD_MIN_TITLES,
  MOOD_PREFER_BONUS,
  MOOD_SHARE,
  NEVER_FACTOR,
  NEVER_MAX_SHARE,
  NEVER_MIN_LIBRARY,
  NEVER_RESCUE_RATING,
  NEVER_SOFT_FACTOR,
  NEVER_SOFT_MIN_LIBRARY,
  PARA_TI_PROFILE_OPTIONS,
  SAVE_WEIGHT,
} from "@/lib/para-ti/taste-constants";

/**
 * Para ti's own reading of a person (FIL-I64-1), pure. Built on the Afinidad scorer with Para ti's
 * weights (saves count, game answers weigh half, unrated watches barely), plus what the plain
 * vector cannot say: which kinds of title the person (almost) never watches, how much of their
 * taste sits in animation, a kind or a language, and what they like within each mood.
 * Hoy, the ficha chip and «Qué vemos juntos» keep the plain scorer.
 */

/** The features one title has as explicit dimensions. */
type TitleShape = { kind: TonightTitle["kind"]; genres: readonly TonightTitle["genres"][number][]; originalLanguage: string | null };

/** Animation for the family (movies: Animación + Familia; series: Kids). */
export const isAnimationFamily = (title: { genres: ReadonlyArray<{ id: number; name?: string }> }) => {
  const ids = new Set(title.genres.map((genre) => genre.id));
  return (ids.has(16) && ids.has(10751)) || ids.has(10762);
};

/** Dimension keys of a title: `kind:SERIES`, `lang:ko`, `anim` / `live`, `genre:35`. */
export const dimensionKeys = (title: TitleShape): string[] => {
  const keys = [isAnimationFamily(title) ? "anim" : "live", `kind:${title.kind}`];
  if (title.originalLanguage) keys.push(`lang:${title.originalLanguage}`);
  for (const genre of title.genres) keys.push(`genre:${genre.id}`);
  return keys;
};

type DimensionStat = {
  /** Titles of the library (watched or saved) with this value. */
  count: number;
  /** Best rating given to one of them (stars or a game answer), null when none is rated. */
  maxRating: number | null;
  /** Sum of the positive taste weight of those titles. */
  positive: number;
  watched: number;
  saved: number;
  ratingSum: number;
  rated: number;
};

export type LibraryDimensions = {
  /** Watched + saved titles. */
  size: number;
  positiveTotal: number;
  stats: ReadonlyMap<string, DimensionStat>;
  genreNames: ReadonlyMap<number, string>;
};

const isSaved = (title: TonightTitle) => title.watchedAt == null && title.seriesStatus !== "DROPPED";

/** What the library holds per dimension value: shares, saves, the best rating. */
export const buildDimensions = (library: readonly TonightTitle[], mean: number, now: Date): LibraryDimensions => {
  const stats = new Map<string, DimensionStat>();
  const genreNames = new Map<number, string>();
  let size = 0;
  let positiveTotal = 0;
  for (const title of library) {
    const watched = title.watchedAt != null;
    if (!watched && !isSaved(title)) continue;
    size += 1;
    const weight = watched
      ? Math.max(
          0,
          watchWeight(
            title,
            mean,
            now,
            PARA_TI_PROFILE_OPTIONS.halfLifeMonths === undefined ? RECENCY_HALF_LIFE_MONTHS : PARA_TI_PROFILE_OPTIONS.halfLifeMonths,
            PARA_TI_PROFILE_OPTIONS.collectionBonus,
            PARA_TI_PROFILE_OPTIONS,
          ),
        )
      : SAVE_WEIGHT;
    positiveTotal += weight;
    for (const genre of title.genres) genreNames.set(genre.id, genre.name);
    for (const key of dimensionKeys(title)) {
      const stat = stats.get(key) ?? { count: 0, maxRating: null, positive: 0, watched: 0, saved: 0, ratingSum: 0, rated: 0 };
      stat.count += 1;
      stat.positive += weight;
      if (watched) stat.watched += 1;
      else stat.saved += 1;
      if (watched && title.rating != null) {
        stat.maxRating = Math.max(stat.maxRating ?? 0, title.rating);
        stat.ratingSum += title.rating;
        stat.rated += 1;
      }
      stats.set(key, stat);
    }
  }
  return { size, positiveTotal, stats, genreNames };
};

/** Whether a value is one the person (almost) never watches or saves. */
export const isNeverValue = (dims: LibraryDimensions, key: string) => {
  if (dims.size < NEVER_SOFT_MIN_LIBRARY) return false;
  const stat = dims.stats.get(key);
  if (!stat) return true;
  return stat.count / dims.size <= NEVER_MAX_SHARE && (stat.maxRating ?? 0) < NEVER_RESCUE_RATING;
};

/**
 * The first «never» value of a candidate, in the order a person would name it: animation, kind,
 * language, then a genre. `live` is never reported (nobody avoids live action).
 */
export const neverValueOf = (
  dims: LibraryDimensions,
  title: TitleShape,
  rejected: ReadonlySet<string> = new Set(),
): string | null => {
  if (dims.size < NEVER_SOFT_MIN_LIBRARY) return null;
  for (const key of dimensionKeys(title)) {
    if (key === "live" || rejected.has(key)) continue;
    if (isNeverValue(dims, key)) return key;
  }
  return null;
};

/** The «Casi no ves …» line for a never value. */
export const neverReason = (dims: LibraryDimensions, key: string): string => {
  if (key === "anim") return "Casi no ves animación";
  if (key === "kind:SERIES") return "Casi no ves series";
  if (key === "kind:MOVIE") return "Casi no ves películas";
  if (key.startsWith("lang:")) return `Casi no ves nada en ${languageName(key.slice(5)).toLowerCase()}`;
  if (key.startsWith("genre:")) {
    const name = dims.genreNames.get(Number(key.slice(6)));
    return name ? `Casi no ves ${name.toLowerCase()}` : "Casi no ves este género";
  }
  return "Fuera de lo que sueles ver";
};

/**
 * How much of the person's positive taste sits in the candidate's animation, kind and language
 * values: 1 when it is where they live, down to DIMENSION_FLOOR when it is rare for them.
 */
export const dimensionFactor = (dims: LibraryDimensions, title: TitleShape) => {
  if (dims.size < NEVER_SOFT_MIN_LIBRARY || dims.positiveTotal <= 0) return 1;
  const keys = dimensionKeys(title).filter((key) => !key.startsWith("genre:"));
  let factor = 1;
  for (const key of keys) {
    const share = (dims.stats.get(key)?.positive ?? 0) / dims.positiveTotal;
    factor = Math.min(factor, Math.min(1, DIMENSION_FLOOR + DIMENSION_SLOPE * share));
  }
  // A small library is not sure yet: half the effect.
  return dims.size < NEVER_MIN_LIBRARY ? 1 - (1 - factor) * 0.5 : factor;
};

export type MoodVectors = Partial<Record<ToneAxis, FeatureVector>>;

const AXES: readonly ToneAxis[] = ["laugh", "cry", "fear", "adrenaline", "think"];

/** Tone of a library title: Claude's when known, else the free reader's. */
export type ToneLookup = (title: TonightTitle) => ToneProfile;
export const rulesTone: ToneLookup = (title) => scoreToneRules({ genres: title.genres, keywords: title.keywords });

/**
 * Per mood, the profile of what the person liked or saved of that mood (their comedies for Reír).
 * A mood with fewer than MOOD_MIN_TITLES such titles is left out (the whole profile stands in).
 */
export const buildMoodVectors = (
  library: readonly TonightTitle[],
  mean: number,
  now: Date,
  toneOf: ToneLookup = rulesTone,
): MoodVectors => {
  const moods: MoodVectors = {};
  const counts = new Map<ToneAxis, number>();
  for (const title of library) {
    const watched = title.watchedAt != null;
    const liked =
      watched &&
      ((title.rating != null && title.rating >= MOOD_LIKED_MIN) || title.listSlugs.includes(FAVORITAS_SLUG));
    if (!liked && !isSaved(title)) continue;
    const weight = liked
      ? Math.max(
          0.2 * (title.ratingImplied ? PARA_TI_PROFILE_OPTIONS.gameAnswerFactor ?? 1 : 1),
          watchWeight(title, mean, now, null, PARA_TI_PROFILE_OPTIONS.collectionBonus, PARA_TI_PROFILE_OPTIONS),
        )
      : SAVE_WEIGHT;
    const tone = toneOf(title);
    const vector = itemVector(title);
    for (const axis of AXES) {
      if (tone[axis] < TONE_BAR[axis]) continue;
      const target = moods[axis] ?? new Map<string, number>();
      addScaled(target, vector, weight);
      moods[axis] = target;
      counts.set(axis, (counts.get(axis) ?? 0) + 1);
    }
  }
  for (const axis of AXES) {
    if ((counts.get(axis) ?? 0) < MOOD_MIN_TITLES) delete moods[axis];
    else freezeVector(moods[axis]!);
  }
  return moods;
};

/** Everything Para ti knows about one person, built once per library change. */
export type ParaTiTaste = {
  scorer: AffinityScorer;
  dims: LibraryDimensions;
  moods: MoodVectors;
  /**
   * Dimension keys the person said «Sí me interesa» to (FIL-I64-2): never treated as «never».
   * Set per request from the never-list; the cached taste has none.
   */
  rejected?: ReadonlySet<string>;
  /** «Tu gusto» per-mood reading (FIL-I64-3): genre ids to prefer or avoid in a toned antojo. */
  moodHints?: Partial<Record<ToneAxis, { prefer: ReadonlySet<number>; avoid: ReadonlySet<number> }>>;
};

export const buildParaTiTaste = (
  library: readonly TonightTitle[],
  events: readonly TonightEvent[],
  now: Date,
  toneOf: ToneLookup = rulesTone,
): ParaTiTaste | null => {
  const scorer = buildAffinityScorer(library, events, now, PARA_TI_PROFILE_OPTIONS);
  if (!scorer) return null;
  const mean = scorer.ctx.profile.mean;
  return {
    scorer,
    dims: buildDimensions(library, mean, now),
    moods: buildMoodVectors(library, mean, now, toneOf),
  };
};

/**
 * Where a hard «never» title lands: under 0, so every plain «Fuera de tu zona» (and the daily jitter)
 * still comes first; its own taste only orders it among other «never» titles.
 */
const NEVER_BELOW = 0.2;

export type ParaTiAffinityScore = {
  level: AffinityLevel;
  /** 0 at «Fuera de tu zona», 1 at «Muy tu estilo», after every Para ti factor (negative for a hard «never»). */
  normalized: number;
  confidence: number;
  /** The never value that capped it, if any. */
  never: string | null;
};

/**
 * Para ti's score of a title the person has not seen. In a toned antojo the taste blends the mood
 * profile with the whole one; explicit dimensions scale it; a «never» value scales it hard, skips
 * the confidence shrink (an unknown territory is low, not «maybe») and caps the level at «baja».
 */
export const paraTiScore = (
  taste: ParaTiTaste,
  title: TonightTitle,
  axis: ToneAxis | null,
  vector: FeatureVector = itemVector(title),
): ParaTiAffinityScore => {
  const { scorer, dims } = taste;
  const { ctx, cutoffs } = scorer;
  const whole = cosine(ctx.profile.vector, vector);
  const mood = axis ? taste.moods[axis] : undefined;
  const value = mood ? MOOD_SHARE * cosine(mood, vector) + (1 - MOOD_SHARE) * whole : whole;
  // Explicit dimensions scale the result on the person's own scale (after the clamp, so a title
  // that saturates «Muy tu estilo» on genre and director still yields to where the person lives).
  const dimension = dimensionFactor(dims, title);

  const never = neverValueOf(dims, title, taste.rejected);
  const hard = never != null && dims.size >= NEVER_MIN_LIBRARY;
  const neverFactor = never ? (hard ? NEVER_FACTOR : NEVER_SOFT_FACTOR) : 1;

  const confidence =
    Math.min(1, ctx.profile.ratedCount / CONFIDENT_RATED) *
    Math.min(1, featureCoverage(ctx.profile, vector) / CONFIDENT_COVERAGE);
  const middle = (cutoffs.high + cutoffs.low) / 2;
  const shrunk = hard ? value : middle + (value - middle) * confidence;
  const span = cutoffs.high - cutoffs.low;
  let normalized =
    (span <= 0 ? 0.5 : Math.min(1, Math.max(0, (shrunk - cutoffs.low) / span))) * dimension * neverFactor;
  // The portrait's reading of this mood (FIL-I64-3): what this person means by «Reír».
  const hints = axis ? taste.moodHints?.[axis] : undefined;
  if (hints && !hard) {
    const ids = title.genres.map((genre) => genre.id);
    if (ids.some((id) => hints.avoid.has(id))) normalized *= MOOD_AVOID_FACTOR;
    else if (ids.some((id) => hints.prefer.has(id))) normalized = Math.min(1, normalized + MOOD_PREFER_BONUS);
  }
  // On the normalized scale: 1 is at or above «Muy tu estilo»'s cutoff, 0 at or below «Fuera de tu zona»'s.
  const level: AffinityLevel = hard ? "baja" : normalized >= 1 - 1e-9 ? "alta" : normalized <= 0 ? "baja" : "media";
  return { level, normalized: hard ? normalized * 0.1 - NEVER_BELOW : normalized, confidence, never };
};

/** The chip and one reason line for the centred card. */
export const paraTiAffinity = (taste: ParaTiTaste, title: TonightTitle, axis: ToneAxis | null) => {
  const score = paraTiScore(taste, title, axis);
  if (score.never && score.level === "baja") {
    return {
      level: score.level,
      label: AFFINITY_LABEL.baja,
      lowConfidence: false,
      reason: neverReason(taste.dims, score.never),
    };
  }
  const result = affinityFor(taste.scorer, title);
  return {
    level: score.level,
    label: AFFINITY_LABEL[score.level],
    lowConfidence: score.confidence < LOW_CONFIDENCE,
    reason: result.reasons.find((item) => item.personal)?.text ?? null,
  };
};

/** «No veo …» (FIL-I64-6): a value under this share of the library is unusual enough to offer. */
export const UNUSUAL_SHARE = 0.05;

export type NeverChip = { type: "animation-family" | "kind" | "lang" | "genre"; value: string; label: string };

/**
 * The one «No veo …» chip for a card: the first of animation, kind, a language other than the
 * person's main one, the title's first genre, that is rare in their library. Null when none is.
 */
export const neverChipFor = (dims: LibraryDimensions, title: TitleShape): NeverChip | null => {
  if (dims.size < NEVER_SOFT_MIN_LIBRARY) return null;
  const rare = (key: string) => (dims.stats.get(key)?.count ?? 0) / dims.size <= UNUSUAL_SHARE;
  if (isAnimationFamily(title) && rare("anim")) return { type: "animation-family", value: "1", label: "No veo animación" };
  if (rare(`kind:${title.kind}`)) return { type: "kind", value: title.kind, label: title.kind === "SERIES" ? "No veo series" : "No veo películas" };
  let main: string | null = null;
  let mainCount = 0;
  for (const [key, stat] of dims.stats) {
    if (key.startsWith("lang:") && stat.count > mainCount) {
      main = key;
      mainCount = stat.count;
    }
  }
  const lang = title.originalLanguage ? `lang:${title.originalLanguage}` : null;
  if (lang && lang !== main && rare(lang)) {
    return { type: "lang", value: title.originalLanguage!, label: `No veo cine en ${languageName(title.originalLanguage!).toLowerCase()}` };
  }
  const genre = title.genres[0];
  if (genre && rare(`genre:${genre.id}`)) return { type: "genre", value: String(genre.id), label: `No veo ${genre.name.toLowerCase()}` };
  return null;
};
