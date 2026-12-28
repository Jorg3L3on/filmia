import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createOverlayHistory, type HistoryHost } from "@/lib/overlay-history";

/** A tab: entries, the popstate that arrives after the move, and timers run by hand. */
const createTab = () => {
  const entries: { state: unknown; url: string }[] = [
    { state: { __NA: true }, url: "/antes" },
    { state: { __NA: true }, url: "/pagina" },
  ];
  let at = 1;
  const capture: ((event: PopStateEvent) => void)[] = [];
  /** What Next and the page hear. */
  const heard: string[] = [];
  let timers: (() => void)[] = [];
  let moves: (() => void)[] = [];
  const host: HistoryHost = {
    history: {
      get state() {
        return entries[at]!.state;
      },
      pushState: (state, _unused, url) => {
        entries.splice(at + 1);
        entries.push({ state, url: url == null ? entries[at]!.url : String(url) });
        at += 1;
      },
      replaceState: (state, _unused, url) => {
        entries[at] = { state, url: url == null ? entries[at]!.url : String(url) };
      },
      back: () => {
        moves.push(() => {
          if (at === 0) return;
          at -= 1;
          let stopped = false;
          const event = { state: entries[at]!.state, stopImmediatePropagation: () => (stopped = true) };
          for (const listener of capture) listener(event as unknown as PopStateEvent);
          if (!stopped) heard.push(entries[at]!.url);
        });
      },
    },
    location: {
      get href() {
        return entries[at]!.url;
      },
    },
    addEventListener: (_type, listener) => capture.push(listener),
    setTimeout: (callback) => timers.push(callback),
  };
  return {
    host,
    heard,
    url: () => entries[at]!.url,
    urls: () => entries.map((entry) => entry.url),
    /** The person presses back; anything our code asks for runs too. */
    back: () => {
      host.history.back();
      while (moves.length > 0) moves.shift()!();
    },
    runTimers: () => {
      const due = timers;
      timers = [];
      for (const timer of due) timer();
    },
    reset: () => {
      moves = [];
    },
  };
};

describe("overlay history", () => {
  let tab: ReturnType<typeof createTab>;
  let overlays: ReturnType<typeof createOverlayHistory>;
  /** A layer that closes when asked, like a Sheet whose state changes. */
  const sheet = (log: string[], name: string) => {
    const release = overlays.open(() => {
      log.push(name);
      release();
    });
    return release;
  };

  beforeEach(() => {
    tab = createTab();
    overlays = createOverlayHistory(tab.host);
  });

  it("closes only the sheet, and the next back leaves the page", () => {
    const closed: string[] = [];
    sheet(closed, "nota");
    tab.back();
    assert.deepEqual(closed, ["nota"]);
    assert.equal(tab.url(), "/pagina");
    assert.deepEqual(tab.heard, [], "the router does not see it");
    tab.back();
    assert.equal(tab.url(), "/antes");
    assert.deepEqual(tab.heard, ["/antes"]);
  });

  it("does not ask for a second press after the sheet was closed with its button", () => {
    sheet([], "nota")();
    tab.back();
    assert.equal(tab.url(), "/antes");
    assert.deepEqual(tab.heard, ["/antes"]);
  });

  it("uses one entry however many times a sheet opens and closes", () => {
    for (let i = 0; i < 5; i += 1) sheet([], "nota")();
    assert.equal(tab.urls().length, 3);
  });

  it("closes stacked sheets one at a time, the top one first", () => {
    const closed: string[] = [];
    sheet(closed, "abajo");
    sheet(closed, "arriba");
    tab.back();
    assert.deepEqual(closed, ["arriba"]);
    tab.back();
    assert.deepEqual(closed, ["arriba", "abajo"]);
    assert.equal(tab.url(), "/pagina");
  });

  it("closes the sheet under one that was closed with its button", () => {
    const closed: string[] = [];
    sheet(closed, "abajo");
    sheet(closed, "arriba")();
    tab.back();
    assert.deepEqual(closed, ["abajo"]);
    assert.equal(tab.url(), "/pagina");
  });

  it("keeps the filter the page wrote in its URL while the sheet was open", () => {
    sheet([], "filtros");
    tab.host.history.replaceState(null, "", "/pagina?genero=terror");
    tab.back();
    assert.equal(tab.url(), "/pagina?genero=terror");
    tab.back();
    assert.equal(tab.url(), "/antes");
  });

  it("skips the page a redirect replaced (a list that was deleted)", () => {
    const release = sheet([], "confirmar");
    release();
    tab.host.history.replaceState({ __NA: true }, "", "/listas");
    tab.back();
    assert.equal(tab.url(), "/antes");
    assert.deepEqual(tab.heard, ["/antes"]);
  });

  it("comes back to the page from a link opened inside the sheet, then leaves it in one press", () => {
    sheet([], "menu")();
    tab.host.history.pushState({ __NA: true }, "", "/ficha");
    tab.back();
    assert.equal(tab.url(), "/pagina");
    assert.deepEqual(tab.heard, ["/pagina"]);
    tab.back();
    assert.equal(tab.url(), "/antes");
  });

  it("gives its entry back to a sheet that is saving and does not close", () => {
    let asked = 0;
    overlays.open(() => {
      asked += 1;
    });
    tab.back();
    tab.runTimers();
    tab.back();
    assert.equal(asked, 2);
    assert.equal(tab.url(), "/pagina");
    assert.deepEqual(tab.heard, []);
  });

  it("leaves ordinary pages alone", () => {
    tab.host.history.pushState({ __NA: true }, "", "/ficha");
    tab.back();
    assert.deepEqual(tab.heard, ["/pagina"]);
  });
});
