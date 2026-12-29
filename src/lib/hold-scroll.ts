/**
 * Keeps the page at one height for a moment, frame by frame, while something else moves it: content
 * that streams in, or Safari putting back the previous page's height just after a new one opens
 * (FIL-164). Any touch, wheel or key of the user lets go at once, and only one hold runs at a time.
 */

/** The hold ends when the page has been still this long; past the ficha unfold (420 ms) on purpose. */
export const HOLD_STILL_MS = 700;
export const HOLD_MAX_MS = 6000;

const USER_EVENTS = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

export type ScrollHost = Pick<
  Window,
  "addEventListener" | "removeEventListener" | "requestAnimationFrame" | "scrollTo" | "scrollY"
> & { performance: Pick<Performance, "now"> };

let release: (() => void) | null = null;

/** While true, scroll events are not the user's: they must not be saved as the place they left. */
export const isHoldingScroll = () => release !== null;

/** Lets go of the page, for another page that takes over. */
export const releaseScroll = () => release?.();

/**
 * `target` is read every frame: the row being held may still be moving. `maxMs` ends the hold even if
 * the page keeps moving: some scrolling (VoiceOver, a scrollbar) gives no sign that it is the user's.
 */
export const holdScroll = (target: () => number, maxMs = HOLD_MAX_MS, host: ScrollHost = window) => {
  releaseScroll();
  let stopped = false;
  const stop = () => {
    stopped = true;
    release = null;
    for (const event of USER_EVENTS) {
      host.removeEventListener(event, stop);
    }
  };
  release = stop;
  for (const event of USER_EVENTS) {
    host.addEventListener(event, stop, { passive: true });
  }
  const started = host.performance.now();
  // The hold counts from the last time the place moved, not from the start: a long page takes longer
  // than that to load, and its rows still slide in after arriving (FIL-162).
  let stillSince: number | null = null;
  const tick = () => {
    if (stopped) {
      return;
    }
    const goal = Math.max(0, target());
    const moved = Math.abs(host.scrollY - goal) >= 2;
    host.scrollTo(0, goal);
    const now = host.performance.now();
    const there = Math.abs(host.scrollY - goal) < 2;
    stillSince = moved || !there ? null : (stillSince ?? now);
    if ((stillSince != null && now - stillSince > HOLD_STILL_MS) || now - started > maxMs) {
      stop();
      return;
    }
    host.requestAnimationFrame(tick);
  };
  host.requestAnimationFrame(tick);
};
