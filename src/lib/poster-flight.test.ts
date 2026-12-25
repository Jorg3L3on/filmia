import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { posterFlightFor, rememberPosterFlight, titleIdFromHref } from "./poster-flight";

describe("poster flight (FIL-I46-2)", () => {
  it("reads the title id from a ficha link", () => {
    assert.equal(titleIdFromHref("/titulos/abc123"), "abc123");
    assert.equal(titleIdFromHref("/titulos/abc123?carta=1"), "abc123");
    assert.equal(titleIdFromHref("http://127.0.0.1:3051/titulos/abc123/"), "abc123");
    assert.equal(titleIdFromHref("/titulos/nuevo"), null);
    assert.equal(titleIdFromHref("/titulos/tmdb/movie/550"), null);
    assert.equal(titleIdFromHref("/listas"), null);
    assert.equal(titleIdFromHref(null), null);
  });

  it("remembers the tapped poster for a few seconds only", () => {
    rememberPosterFlight("t1", "/_next/image?url=a.jpg", 1000);
    assert.equal(posterFlightFor("t1", 2000), "/_next/image?url=a.jpg");
    assert.equal(posterFlightFor("t1", 1000 + 9000), null);
    assert.equal(posterFlightFor("other", 2000), null);
  });
});

import { cssTimeMs, flipFrom, markHistoryPop, rememberPosterRect, takePosterReturn, trackPosterPlace } from "./poster-flight";

describe("poster return flight (FIL-I46-2)", () => {
  const ficha = { x: 110, y: 70, width: 168, height: 252 };
  const row = { x: 16, y: 240, width: 84, height: 126 };

  it("only flies home right after a history traversal, and only the opened poster", () => {
    rememberPosterFlight("t2", "", 9_900);
    rememberPosterRect("other", ficha, 10_000);
    rememberPosterRect("t2", ficha, 10_000);
    assert.equal(takePosterReturn("t2", 10_200), null, "no pop yet: a forward tap has its view transition");
    rememberPosterRect("t2", ficha, 10_000);
    markHistoryPop(10_100);
    assert.equal(takePosterReturn("other", 10_300), null, "a poster the tap did not open stays put");
    assert.deepEqual(takePosterReturn("t2", 10_300), ficha);
    assert.equal(takePosterReturn("t2", 10_300), null, "used once");
  });

  it("maps the ficha poster onto the row tile", () => {
    assert.deepEqual(flipFrom(ficha, row), { x: 94, y: -170, sx: 2, sy: 2 });
  });
});

describe("poster place (FIL-125)", () => {
  /** A poster on a page scrolled 100 px down that counts how often it is measured. */
  const poster = (rect: { x: number; y: number; width: number; height: number }) => {
    const node = {
      isConnected: true,
      measured: 0,
      getBoundingClientRect: () => {
        node.measured += 1;
        return (node.isConnected ? rect : { x: 0, y: 0, width: 0, height: 0 }) as DOMRect;
      },
    };
    return node;
  };
  const view = { scrollX: 0, scrollY: 100, location: { pathname: "/watchlist" } };
  const globals = globalThis as { window?: unknown };
  before(() => {
    globals.window = view;
  });
  after(() => {
    delete globals.window;
  });

  const row = { x: 16, y: 240, width: 84, height: 126 };
  const hero = { x: 110, y: 70, width: 168, height: 252 };

  it("never measures a poster the last tap did not open", () => {
    rememberPosterFlight("open", "");
    const others = Array.from({ length: 50 }, () => poster(row));
    const leave = others.map((node, index) => trackPosterPlace(`row-${index}`, node));
    leave.forEach((cleanup) => cleanup());
    assert.equal(others.reduce((sum, node) => sum + node.measured, 0), 0);
  });

  it("records a row opened after it mounted, and the ficha's poster on the way back", () => {
    const tile = poster(row);
    const leaveList = trackPosterPlace("a", tile);
    assert.equal(tile.measured, 0);
    rememberPosterFlight("a", "");
    leaveList();
    assert.equal(tile.measured, 1);
    const leaveFicha = trackPosterPlace("a", poster(hero));
    markHistoryPop();
    leaveFicha();
    assert.deepEqual(takePosterReturn("a"), hero);
  });

  it("falls back to where the opened poster mounted when it leaves already detached", () => {
    rememberPosterFlight("b", "");
    const node = poster(hero);
    const leave = trackPosterPlace("b", node);
    node.isConnected = false;
    view.scrollY = 130;
    markHistoryPop();
    leave();
    view.scrollY = 100;
    assert.deepEqual(takePosterReturn("b"), { ...hero, y: hero.y - 30 });
  });

  it("records the open ficha's own poster even when the next tap opened another one", () => {
    view.location.pathname = "/titulos/a";
    const heroNode = poster(hero);
    const rail = poster(row);
    const leave = [trackPosterPlace("a", heroNode), trackPosterPlace("c", rail)];
    rememberPosterFlight("b", "");
    view.location.pathname = "/titulos/b";
    leave.forEach((cleanup) => cleanup());
    assert.equal(rail.measured, 0);
    rememberPosterFlight("a", ""); // «Volver a A»
    markHistoryPop();
    assert.deepEqual(takePosterReturn("a"), hero);
    view.location.pathname = "/watchlist";
  });

  it("only the last opened ficha flies: A, then B from A, then back twice", () => {
    rememberPosterFlight("a", "");
    const leaveA = trackPosterPlace("a", poster(hero));
    rememberPosterFlight("b", "");
    leaveA();
    const leaveB = trackPosterPlace("b", poster(hero));
    markHistoryPop();
    leaveB();
    assert.equal(takePosterReturn("a"), null);
    assert.deepEqual(takePosterReturn("b"), hero);
    assert.equal(takePosterReturn("a"), null);
  });
});

describe("cssTimeMs", () => {
  it("reads ms and s tokens", () => {
    assert.equal(cssTimeMs(" 380ms"), 380);
    assert.equal(cssTimeMs("0.38s"), 380);
    assert.equal(cssTimeMs("bogus"), 0);
  });
});
