/**
 * Who is due a new portrait tonight (FIL-I64-3), pure. A person with at least `minTitles` (from
 * /admin, FIL-58; never fewer than one)
 * titles is due when they have no Claude portrait yet, or their history moved by at least
 * PORTRAIT_SIGNAL_STEP signals since the last one. Most recently active first, capped per run.
 */

/** The minimum before FIL-58; /admin now decides (default 0: anyone with a title). */
export const PORTRAIT_MIN_TITLES = 20;
export const PORTRAIT_SIGNAL_STEP = 10;
export const PORTRAIT_MAX_PEOPLE_PER_RUN = 10;

export type PortraitCandidate = {
  userId: string;
  titles: number;
  /** titles + ratings + taste PickEvents (more_like, less_like, not_today, passed). */
  signals: number;
  lastActiveAt: Date | null;
  aiPortrait: boolean;
  signalsAtPortrait: number;
};

export const duePortraits = (people: readonly PortraitCandidate[], limit = PORTRAIT_MAX_PEOPLE_PER_RUN, minTitles = PORTRAIT_MIN_TITLES) =>
  people
    .filter(
      (person) =>
        person.titles >= Math.max(1, minTitles) &&
        (!person.aiPortrait || person.signals - person.signalsAtPortrait >= PORTRAIT_SIGNAL_STEP),
    )
    .sort((a, b) => (b.lastActiveAt?.getTime() ?? 0) - (a.lastActiveAt?.getTime() ?? 0))
    .slice(0, limit);
