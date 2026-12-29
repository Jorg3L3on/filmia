/**
 * When the last real back happened: the browser's (popstate) or the back button's. Only then may a
 * visit go back in the saved trail and return to its place.
 *
 * `instrumentation-client.ts` listens before Next starts: listeners on `window` run in the order
 * they were added, and Next draws the page inside its own. Heard after it, the browser's back was
 * taken for a new visit and its place was lost (FIL-162).
 */

const BACK_WINDOW_MS = 2000;

let backAt = Number.NEGATIVE_INFINITY;

/** The back button calls this right before it navigates. */
export const markBackNavigation = () => {
  backAt = performance.now();
};

export const isBackVisit = () => performance.now() - backAt < BACK_WINDOW_MS;

/** One back, one visit. */
export const backVisitDone = () => {
  backAt = Number.NEGATIVE_INFINITY;
};

export const listenForBack = (host: Pick<Window, "addEventListener">) => {
  host.addEventListener("popstate", markBackNavigation);
};
