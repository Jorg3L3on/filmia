import type { TasteProfileOptions } from "@/lib/tonight/profile";
import { AFFINITY_PROFILE_OPTIONS } from "@/lib/tonight/affinity";

/**
 * How Para ti reads a person (FIL-I64-1). Numbers live here so they can be tuned in one place;
 * the behaviour they drive is pinned in the doc «Plan» on FIL-I64 («Phase 1 spec»).
 */

/** A ¿Las viste? answer weighs half of the same value in stars (its baseline stays 7). */
export const GAME_ANSWER_FACTOR = 0.5;
/** A dated watch with no rating: barely a signal. Hoy keeps 0.3. */
export const UNRATED_DATED = 0.1;
/** A «vista alguna vez» with no date and no rating says even less. */
export const UNRATED_UNDATED = 0.05;
/** Every Quiero ver title, flat in time; never an anchor. */
export const SAVE_WEIGHT = 0.35;

/** Para ti's profile: Afinidad's settings (flat recency, collections) plus the weights above. */
export const PARA_TI_PROFILE_OPTIONS: TasteProfileOptions = {
  ...AFFINITY_PROFILE_OPTIONS,
  gameAnswerFactor: GAME_ANSWER_FACTOR,
  unratedWeight: UNRATED_DATED,
  unratedUndatedWeight: UNRATED_UNDATED,
  saveWeight: SAVE_WEIGHT,
};

/** Library (watched + saved) from which a «never» value is a hard «Fuera de tu zona». */
export const NEVER_MIN_LIBRARY = 100;
/** Below it, from this size a «never» value only weighs a little; under it nothing. */
export const NEVER_SOFT_MIN_LIBRARY = 20;
/** A value is «never» at or under this share of the library, with nothing rated ≥ NEVER_RESCUE_RATING. */
export const NEVER_MAX_SHARE = 0.01;
export const NEVER_RESCUE_RATING = 8;
/** Taste multiplier for a «never» candidate: full library / 20–99 titles. */
export const NEVER_FACTOR = 0.3;
export const NEVER_SOFT_FACTOR = 0.7;

/**
 * Explicit dimensions (animation + family, kind, original language): a candidate's taste is scaled
 * by how much of the person's positive taste sits in its value, `floor + slope × share`, capped at 1.
 * Someone whose liked films are 5 % animated gets animated films at about half their cosine.
 */
export const DIMENSION_FLOOR = 0.4;
export const DIMENSION_SLOPE = 2;

/** A mood profile needs this many liked or saved titles of that mood; fewer = the whole profile. */
export const MOOD_MIN_TITLES = 8;
/** Taste in a toned antojo: this much the mood profile, the rest the whole profile. */
export const MOOD_SHARE = 0.6;
/** «Liked» for the mood profile: rated this or more (stars or a game answer), or in Favoritas. */
export const MOOD_LIKED_MIN = 7;

/** The portrait's per-mood hints (FIL-I64-3): a title it says this person prefers / avoids in that mood. */
export const MOOD_PREFER_BONUS = 0.15;
export const MOOD_AVOID_FACTOR = 0.5;
