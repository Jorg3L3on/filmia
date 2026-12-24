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
