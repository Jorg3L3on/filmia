import { pageKeyOf } from "@/lib/nav-origin";

/**
 * Pages that took another page's place in the browser's history: a redirect, or `router.replace`.
 * A poster links to the film's general ficha, and a film the user already has goes on to their own:
 * two addresses, one step for the browser. The saved trail must count it as one too, or the way
 * back does not find the list below and its place is lost (FIL-163).
 */

export type SwapHost = {
  history: Pick<History, "pushState" | "replaceState">;
  location: { readonly href: string };
  addEventListener: (type: "popstate", listener: () => void) => void;
};

/** The last swap on the entry on screen; several in a row (a redirect to a redirect) add up. */
let swap: { from: string[]; to: string } | null = null;

const keyAt = (host: SwapHost) => {
  const { pathname, search } = new URL(host.location.href);
  return pageKeyOf(`${pathname}${search}`);
};

/** `instrumentation-client.ts` calls it before Next starts, so Next's own writes pass through here. */
export const listenForSwaps = (host: SwapHost) => {
  const { history } = host;
  const replace = history.replaceState;
  history.replaceState = (data, unused, url) => {
    const before = keyAt(host);
    replace.call(history, data, unused, url);
    const after = keyAt(host);
    if (before !== after) {
      swap = { from: [...(swap?.to === before ? swap.from : []), before], to: after };
    }
  };
  const push = history.pushState;
  history.pushState = (data, unused, url) => {
    push.call(history, data, unused, url);
    swap = null;
  };
  host.addEventListener("popstate", () => {
    swap = null;
  });
};

/** Did `href` take the place of `previous` on this very step? */
export const isPageSwap = (previous: string | undefined, href: string) =>
  previous !== undefined && swap !== null && swap.to === pageKeyOf(href) && swap.from.includes(pageKeyOf(previous));
