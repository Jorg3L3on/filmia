/** Pure maths of the play clock ring (FIL-I73-2): worked from the start time, never from counted ticks. */

export const TIMER_URGENT_SECONDS = 3;

/** Share of the ring still full, 1 → 0. */
export const ringFraction = (elapsedMs: number, seconds: number): number => {
  if (seconds <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - elapsedMs / (seconds * 1000)));
};

/** Whole seconds left, rounded up: 10 → 1, then 0 when time is up. */
export const secondsLeft = (elapsedMs: number, seconds: number): number => Math.max(0, Math.ceil(seconds - elapsedMs / 1000));

/** The last seconds: red, beating, ticking. Never for a finished or untimed clock. */
export const isUrgent = (elapsedMs: number, seconds: number): boolean => {
  if (seconds <= 0) return false;
  const left = secondsLeft(elapsedMs, seconds);
  return left > 0 && left <= Math.min(TIMER_URGENT_SECONDS, seconds);
};

/** The second marks around the pot (FIL-I74-3): one per second, in degrees clockwise from the top. */
export const ringTickAngles = (seconds: number): number[] =>
  seconds > 0 ? Array.from({ length: seconds }, (_, index) => (index * 360) / seconds) : [];

/**
 * Whether mark `index` is already behind the emptying arc. The arc runs clockwise from the top and
 * shrinks from its end, so the mark at the top is the last one to go.
 */
export const tickSpent = (index: number, elapsedMs: number, seconds: number): boolean =>
  seconds > 0 && index / seconds >= ringFraction(elapsedMs, seconds);
