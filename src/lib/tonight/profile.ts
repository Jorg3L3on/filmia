import {
  addScaled,
  clamp,
  cosine,
  freezeVector,
  itemVector,
  type FeatureVector,
} from "@/lib/tonight/features";
import { monthsBetween } from "@/lib/tonight/time";
import type { TonightEvent, TonightTitle } from "@/lib/tonight/types";
import { FAVORITAS_SLUG, FIXED_LIST_SLUGS, POR_REWATCH_SLUG } from "@/lib/list-slugs";

export type TasteAnchor = {
  titleId: string;
  name: string;
  rating: number | null;
  /** A ¿Las viste? «me gustó», not stars: «Porque te gustó X». */
  ratingImplied?: boolean;
  vector: FeatureVector;
  weight: number;
};

export type PersonAffinity = {
  id: number;
  name: string;
  count: number;
  avgRating: number | null;
};

export type TasteProfile = {
  vector: FeatureVector;
  /** Mean personal rating (1–10) over rated titles; 7 when fewer than 3 ratings. */
  mean: number;
  ratedCount: number;
  size: number;
  /** Quiero ver titles read as intent (0 unless `saveWeight` is set). */
  savedCount?: number;
  anchors: TasteAnchor[];
  genreAffinity: Map<number, number>;
  people: Map<number, PersonAffinity>;
};

export const RECENCY_HALF_LIFE_MONTHS = 18;
/** Where a rating means «neither»: the default mean, and the baseline of implied ratings. */
export const NEUTRAL_RATING = 7;
export const RECENCY_FLOOR = 0.15;
export const UNRATED_WEIGHT = 0.3;
export const DROPPED_WEIGHT = -0.8;
export const FEEDBACK_NUDGE = 0.5;
export const ANCHOR_MIN_RATING = 8;
export const ANCHOR_LIMIT = 16;
/** Quiero ver says what you want, not what you liked: half the weight of a neutral watch. */
export const QUEUE_WEIGHT = 0.5;

/**
 * How much a watch still says about you. `halfLifeMonths: null` = flat (no forgetting):
 * «¿me gustaría?» (FIL-I9) remembers longer than «¿esta noche?».
 */
export const recencyWeight = (
  watchedAt: Date | null,
  now: Date,
  halfLifeMonths: number | null = RECENCY_HALF_LIFE_MONTHS,
) => {
  if (halfLifeMonths == null) {
    return 1;
  }
  if (!watchedAt) {
    return 0.6;
  }
  const months = monthsBetween(watchedAt, now);
  return Math.max(RECENCY_FLOOR, Math.pow(0.5, months / halfLifeMonths));
};

const FIXED_SLUGS: ReadonlySet<string> = new Set(FIXED_LIST_SLUGS);

/** The user's own collections («Comedia»…) a title is in: not Quiero ver, Favoritas… */
export const customListCount = (title: TonightTitle) =>
  title.listSlugs.filter((slug) => !FIXED_SLUGS.has(slug)).length;

export type TasteProfileOptions = {
  /** Recency half-life; `null` = flat. Default: Hoy's 18 months. */
  halfLifeMonths?: number | null;
  /**
   * Mild positive evidence for a watched title kept in one of your own collections (FIL-I9).
   * Added to an unrated or liked watch, never to one you rated below your mean. Default 0 (Hoy).
   */
  collectionBonus?: number;
} & TasteWeightOptions;

/**
 * How much each kind of signal says (FIL-I64-1). Defaults are Hoy's: a game answer weighs like
 * stars, an unrated watch 0.3, saves are not read. Para ti passes its own (`PARA_TI_PROFILE_OPTIONS`).
 */
export type TasteWeightOptions = {
  /** Multiplier on a ¿Las viste? answer's weight (stars = 1). Default 1. */
  gameAnswerFactor?: number;
  /** A dated watch with no rating. Default UNRATED_WEIGHT. */
  unratedWeight?: number;
  /** A «vista alguna vez» with no date and no rating. Default: `unratedWeight`. */
  unratedUndatedWeight?: number;
  /** Every Quiero ver title as intent, flat in time; never an anchor. Default 0 (not read). */
  saveWeight?: number;
};

/** Base weight of a watched title: how much it says about your taste, signed. */
export const titleTasteWeight = (title: TonightTitle, mean: number, options: TasteWeightOptions = {}) => {
  if (title.kind === "SERIES" && title.seriesStatus === "DROPPED") {
    return DROPPED_WEIGHT;
  }
  // An implied rating («Me gustó» / «No tanto», FIL-I26 / FIL-I47-3) is absolute, not relative to
  // the person's stars: against the neutral 7, so ten «Me gustó» never cancel out to no taste at all.
  const baseline = title.ratingImplied ? NEUTRAL_RATING : mean;
  const unrated = options.unratedWeight ?? UNRATED_WEIGHT;
  let weight =
    title.rating == null
      ? title.watchedUndated
        ? (options.unratedUndatedWeight ?? unrated)
        : unrated
      : clamp((title.rating - baseline) / 2, -1.5, 1.5) * (title.ratingImplied ? (options.gameAnswerFactor ?? 1) : 1);
  if (title.listSlugs.includes(FAVORITAS_SLUG)) {
    weight = Math.max(weight, 0.8) * 1.5;
  } else if (title.listSlugs.includes(POR_REWATCH_SLUG)) {
    weight = Math.max(weight, 0.6) * 1.2;
  }
  return weight;
};

/** Signed weight a watched title carries in the profile (taste × list bonus × recency). */
export const watchWeight = (
  title: TonightTitle,
  mean: number,
  now: Date,
  halfLifeMonths: number | null = RECENCY_HALF_LIFE_MONTHS,
  collectionBonus = 0,
  weights: TasteWeightOptions = {},
) => {
  let base = titleTasteWeight(title, mean, weights);
  if (collectionBonus !== 0 && base >= 0 && customListCount(title) > 0) {
    base += collectionBonus;
  }
  return base * recencyWeight(title.watchedAt, now, halfLifeMonths);
};

export const buildTasteProfile = (
  titles: readonly TonightTitle[],
  events: readonly TonightEvent[],
  now: Date,
  options: TasteProfileOptions = {},
): TasteProfile => {
  const halfLife =
    options.halfLifeMonths === undefined ? RECENCY_HALF_LIFE_MONTHS : options.halfLifeMonths;
  const collectionBonus = options.collectionBonus ?? 0;
  const watched = titles.filter((title) => title.watchedAt != null);
  // The mean that centres stars: the person's own stars only (implied ratings have their own baseline).
  const rated = watched.filter((title) => title.rating != null && !title.ratingImplied);
  const mean =
    rated.length >= 3
      ? rated.reduce((sum, title) => sum + (title.rating ?? 0), 0) / rated.length
      : NEUTRAL_RATING;

  const vector: FeatureVector = new Map();
  const genreAffinity = new Map<number, number>();
  const people = new Map<number, PersonAffinity>();
  const anchors: TasteAnchor[] = [];

  for (const title of watched) {
    const weight = watchWeight(title, mean, now, halfLife, collectionBonus, options);
    if (weight === 0) {
      continue;
    }
    const itemVec = itemVector(title);
    addScaled(vector, itemVec, weight);

    for (const genre of title.genres) {
      genreAffinity.set(genre.id, (genreAffinity.get(genre.id) ?? 0) + weight);
    }
    for (const person of title.people) {
      if (person.role === "cast") {
        continue;
      }
      const current = people.get(person.id) ?? {
        id: person.id,
        name: person.name,
        count: 0,
        avgRating: null,
      };
      const ratings = current.avgRating == null ? [] : [current.avgRating * current.count];
      const total = (ratings[0] ?? 0) + (title.rating ?? 0);
      const ratedCount = (current.avgRating == null ? 0 : current.count) + (title.rating == null ? 0 : 1);
      people.set(person.id, {
        ...current,
        count: current.count + 1,
        avgRating: ratedCount > 0 ? total / ratedCount : current.avgRating,
      });
    }

    const isFavorite = title.listSlugs.includes(FAVORITAS_SLUG);
    if ((title.rating != null && title.rating >= ANCHOR_MIN_RATING) || isFavorite) {
      anchors.push({
        titleId: title.id,
        name: title.name,
        rating: title.rating,
        ...(title.ratingImplied ? { ratingImplied: true } : {}),
        vector: itemVec,
        weight,
      });
    }
  }

  // Quiero ver as intent (FIL-I64-1, Para ti only): what you saved says what you want to see.
  const saveWeight = options.saveWeight ?? 0;
  let savedCount = 0;
  if (saveWeight > 0) {
    for (const title of titles) {
      if (title.watchedAt != null || title.seriesStatus === "DROPPED") {
        continue;
      }
      savedCount += 1;
      addScaled(vector, itemVector(title), saveWeight);
      for (const genre of title.genres) {
        genreAffinity.set(genre.id, (genreAffinity.get(genre.id) ?? 0) + saveWeight);
      }
    }
  }

  // Más así / Menos así nudge the profile toward or away from that title's features.
  const byId = new Map(titles.map((title) => [title.id, title]));
  for (const event of events) {
    if (event.kind !== "more_like" && event.kind !== "less_like") {
      continue;
    }
    const title = byId.get(event.titleId);
    if (!title) {
      continue;
    }
    addScaled(vector, itemVector(title), event.kind === "more_like" ? FEEDBACK_NUDGE : -FEEDBACK_NUDGE);
  }

  anchors.sort((a, b) => b.weight - a.weight);

  return {
    vector: freezeVector(vector),
    mean,
    ratedCount: rated.length,
    size: watched.length,
    savedCount,
    anchors: anchors.slice(0, ANCHOR_LIMIT),
    genreAffinity,
    people,
  };
};

/** Watched title closest to this one — the «Porque le diste 5★ a…» anchor. */
export const closestAnchor = (profile: TasteProfile, vector: FeatureVector) => {
  let best: { anchor: TasteAnchor; similarity: number } | null = null;
  for (const anchor of profile.anchors) {
    const similarity = cosine(anchor.vector, vector);
    if (!best || similarity > best.similarity) {
      best = { anchor, similarity };
    }
  }
  return best;
};

/**
 * The profile as recommendations see it: what you watched plus what you saved for later, the
 * latter at `QUEUE_WEIGHT` and fading with how long ago you added it. Someone with no watches
 * and a few saved films still gets a taste. The queue's own ranking keeps the plain profile,
 * so adding this changes nothing for the titles already in Quiero ver.
 */
export const withQueueTaste = (
  profile: TasteProfile,
  queued: ReadonlyArray<{ title: TonightTitle; addedAt: Date }>,
  now: Date,
): TasteProfile => {
  if (queued.length === 0) {
    return profile;
  }
  const vector: FeatureVector = new Map(profile.vector);
  const genreAffinity = new Map(profile.genreAffinity);
  for (const { title, addedAt } of queued) {
    const weight = QUEUE_WEIGHT * recencyWeight(addedAt, now);
    addScaled(vector, itemVector(title), weight);
    for (const genre of title.genres) {
      genreAffinity.set(genre.id, (genreAffinity.get(genre.id) ?? 0) + weight);
    }
  }
  return { ...profile, vector: freezeVector(vector), genreAffinity, size: profile.size + queued.length };
};
