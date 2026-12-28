import type { MouseEvent, PointerEvent } from "react";

/** How long the browser gets to send the click of a lift before we act without it. */
export const CLICK_WAIT_MS = 80;
/** A finger that moved more than this was not tapping. */
const TAP_SLOP_PX = 10;

/**
 * Safari on iPhone drops the click of a tap when something tappable shows up anywhere on the page
 * while the finger is down (it takes the tap for a hover). Rows tapped one after another while the
 * page behind refreshes lost every other tap (FIL-156). This runs the action on the lift when the
 * click does not come, and never twice for one tap. A scroll ends in `pointercancel`: no action.
 *
 * One per button: keep it in state, `const [sureTap] = useState(createSureTap)`.
 */
export const createSureTap = () => {
  let down: { id: number; x: number; y: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** The last touch already ran its action: its click, if it still comes, is spent. */
  let spent = false;

  return (action: () => void) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      spent = false;
      down =
        event.pointerType === "touch" && event.isPrimary && !event.currentTarget.disabled
          ? { id: event.pointerId, x: event.clientX, y: event.clientY }
          : null;
    },
    onPointerCancel: () => {
      down = null;
    },
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
      const start = down;
      down = null;
      if (
        start?.id !== event.pointerId ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP_PX
      ) {
        return;
      }
      timer = setTimeout(() => {
        timer = null;
        spent = true;
        action();
      }, CLICK_WAIT_MS);
    },
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      // `detail` is 0 for the keyboard and screen readers: always a new press.
      if (spent && event.detail !== 0) {
        spent = false;
        return;
      }
      action();
    },
  });
};
