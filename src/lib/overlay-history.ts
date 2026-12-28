/**
 * Back closes the open sheet, not the page under it (FIL-139).
 *
 * Opening a layer adds one history entry with the same URL. Back returns to the entry below:
 * the layer closes and the page never hears about it. A layer closed by its own button leaves its
 * entry behind, because taking it back would race with the link that closed it; the next layer uses
 * it again, and Back walks over it without anyone having to press twice.
 *
 * `history.state[KEY]` says which entries are ours: `id` is shared by an entry and the layers opened
 * on it, `depth` is 0 for the page itself. Next keeps its own keys next to ours.
 */

const KEY = "filmiaHoja";
/** A layer that refused to close (it is saving) gets its entry back after this. */
const REFUSED_MS = 120;
/** Back over a leftover entry found nothing below: the page was the first of the tab. */
const NOWHERE_MS = 400;

type Mark = { id: string; depth: number };
type State = Record<string, unknown> | null;
type Layer = { close: () => void };

export type HistoryHost = {
  history: {
    readonly state: unknown;
    pushState: (data: unknown, unused: string, url?: string | URL | null) => void;
    replaceState: (data: unknown, unused: string, url?: string | URL | null) => void;
    back: () => void;
  };
  location: { readonly href: string };
  addEventListener: (type: "popstate", listener: (event: PopStateEvent) => void) => void;
  setTimeout: (callback: () => void, ms: number) => unknown;
};

const markOf = (state: State): Mark | null => {
  const value = state?.[KEY] as Mark | undefined;
  return value && typeof value.id === "string" && typeof value.depth === "number" ? value : null;
};

export const createOverlayHistory = (host: HistoryHost) => {
  const { history } = host;
  const layers: Layer[] = [];
  /** The entry on screen. When a popstate arrives the browser has already moved, so it is kept here. */
  let now: { state: State; href: string } = { state: null, href: "" };
  let marks = 0;

  const read = () => {
    now = { state: (history.state as State) ?? null, href: host.location.href };
  };
  read();

  // Every rewrite of an entry of ours keeps its mark, whoever writes it (a filter kept in the URL,
  // Next after a save, a redirect that replaces the page).
  const replace = history.replaceState;
  history.replaceState = (data, unused, url) => {
    const mark = markOf(now.state);
    const kept = mark && !markOf(data as State) ? { ...((data as State) ?? {}), [KEY]: mark } : data;
    replace.call(history, kept, unused, url);
    read();
  };
  const push = history.pushState;
  history.pushState = (data, unused, url) => {
    push.call(history, data, unused, url);
    read();
  };

  /** One entry per open layer; leftover ones are used first. */
  const cover = () => {
    while (layers.length > (markOf(now.state)?.depth ?? 0)) {
      let mark = markOf(now.state);
      if (!mark) {
        marks += 1;
        mark = { id: `${Date.now().toString(36)}-${marks}`, depth: 0 };
        history.replaceState({ ...now.state, [KEY]: mark }, "");
      }
      history.pushState({ ...now.state, [KEY]: { id: mark.id, depth: mark.depth + 1 } }, "");
    }
  };

  host.addEventListener("popstate", (event) => {
    const left = now;
    read();
    const from = markOf(left.state);
    const to = markOf(now.state);
    if (!from || !to || from.id !== to.id || to.depth >= from.depth) {
      return;
    }
    // Same page: neither Next nor the saved scroll positions should see this as a navigation.
    event.stopImmediatePropagation();
    const closing = layers.slice(to.depth);
    if (closing.length === 0) {
      const landed = now;
      history.back();
      host.setTimeout(() => {
        if (now === landed) {
          history.replaceState({ ...left.state, [KEY]: to }, "", left.href);
        }
      }, NOWHERE_MS);
      return;
    }
    // What the page wrote in its URL while the layer was open (a filter) stays.
    history.replaceState({ ...left.state, [KEY]: to }, "", left.href);
    for (const layer of closing.reverse()) {
      layer.close();
    }
    host.setTimeout(() => {
      if (closing.some((layer) => layers.includes(layer))) {
        cover();
      }
    }, REFUSED_MS);
  });

  return {
    /** Call when a layer opens; the returned function, when it closes. */
    open: (close: () => void) => {
      const layer: Layer = { close };
      layers.push(layer);
      read();
      cover();
      return () => {
        const index = layers.indexOf(layer);
        if (index !== -1) {
          layers.splice(index, 1);
        }
      };
    },
  };
};

let shared: ReturnType<typeof createOverlayHistory> | null = null;

/**
 * One per page load. `instrumentation-client.ts` makes it before Next starts: listeners on `window`
 * run in the order they were added (capture does not go first there), and this one must be first.
 */
export const overlayHistory = () => {
  shared ??= createOverlayHistory(window as unknown as HistoryHost);
  return shared;
};
