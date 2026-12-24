/**
 * Quiero ver draws a row when it is about to be seen (FIL-119). The others wait as one short
 * element with their title, in their place and at the height a skipped `.ficha-row` already had,
 * so the scrollbar, the way back to a row and Find in page keep working.
 */

/** Rows drawn from the start: about four phone screens, also in the server's HTML. */
export const ROWS_FIRST = 24;
/** How far ahead of the screen a waiting row is drawn. */
export const ROWS_AHEAD_PX = 1200;

/** Entry stagger of a row drawn while scrolling: a delay so far back that the entry is already over. */
export const SETTLED_STAGGER = -100;

export const startsWithList = (index: number) => index < ROWS_FIRST;

/** Rows that never wait: the first ones, the unfolded one and the one the keyboard is on. */
export const drawsAtOnce = ({ index, expanded, selected }: { index: number; expanded: boolean; selected: boolean }) =>
  startsWithList(index) || expanded || selected;

/** Any part of the row on screen (a waiting row that lands there is drawn before the next paint). */
export const isOnScreen = ({ top, bottom }: { top: number; bottom: number }, viewportHeight: number) =>
  bottom > 0 && top < viewportHeight;

let observer: IntersectionObserver | null = null;
const waiting = new WeakMap<Element, () => void>();

/** Calls `onNear` once when the row comes within `ROWS_AHEAD_PX`; one observer serves every row. */
export const watchRowNear = (row: Element, onNear: () => void) => {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) waiting.get(entry.target)?.();
      }
    },
    { rootMargin: `${ROWS_AHEAD_PX}px 0px` },
  );
  const watcher = observer;
  waiting.set(row, onNear);
  watcher.observe(row);
  return () => {
    waiting.delete(row);
    watcher.unobserve(row);
  };
};
