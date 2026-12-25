import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { drawsAtOnce, isOnScreen, ROWS_AHEAD_PX, ROWS_FIRST, startsWithList, watchRowNear } from "./watchlist-rows-drawn";

describe("which rows of Quiero ver are drawn (FIL-119)", () => {
  const folded = { expanded: false, selected: false };

  it("draws the first rows with the list and leaves the rest waiting", () => {
    assert.equal(startsWithList(ROWS_FIRST - 1), true);
    assert.equal(startsWithList(ROWS_FIRST), false);
    assert.equal(drawsAtOnce({ index: ROWS_FIRST, ...folded }), false);
    assert.equal(drawsAtOnce({ index: 3999, ...folded }), false);
  });

  it("never keeps the unfolded row or the keyboard's row waiting", () => {
    assert.equal(drawsAtOnce({ index: 480, expanded: true, selected: false }), true);
    assert.equal(drawsAtOnce({ index: 480, expanded: false, selected: true }), true);
  });

  it("knows a row on screen from one above or below it", () => {
    assert.equal(isOnScreen({ top: -119, bottom: 1 }, 844), true);
    assert.equal(isOnScreen({ top: 843, bottom: 963 }, 844), true);
    assert.equal(isOnScreen({ top: -120, bottom: 0 }, 844), false);
    assert.equal(isOnScreen({ top: 844, bottom: 964 }, 844), false);
  });

  it("gives a waiting row the height a skipped .ficha-row has, so nothing moves when it is drawn", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const skipped = Number(css.match(/\.ficha-row \{[^}]*contain-intrinsic-size: auto (\d+)px/)?.[1]);
    const waiting = Number(css.match(/\.ficha-waiting \{[^}]*?\bheight: (\d+)px/)?.[1]);
    assert.equal(waiting, skipped + 2, "118px plus the row's two 1px borders");
  });
});

describe("watchRowNear", () => {
  type Report = (entries: { target: Element; isIntersecting: boolean }[]) => void;
  const observers: { report: Report; margin?: string; rows: Set<Element> }[] = [];
  const original = globalThis.IntersectionObserver;

  before(() => {
    globalThis.IntersectionObserver = class {
      rows = new Set<Element>();
      constructor(report: Report, options?: IntersectionObserverInit) {
        observers.push({ report, margin: options?.rootMargin, rows: this.rows });
      }
      observe(row: Element) {
        this.rows.add(row);
      }
      unobserve(row: Element) {
        this.rows.delete(row);
      }
    } as unknown as typeof IntersectionObserver;
  });
  after(() => {
    globalThis.IntersectionObserver = original;
  });

  it("tells only the row that came near, with one observer for all of them, and lets go of it", () => {
    const [near, far] = [{}, {}] as Element[];
    const drawn: string[] = [];
    const stopNear = watchRowNear(near, () => drawn.push("near"));
    const stopFar = watchRowNear(far, () => drawn.push("far"));

    assert.equal(observers.length, 1);
    assert.equal(observers[0].margin, `${ROWS_AHEAD_PX}px 0px`);
    observers[0].report([{ target: near, isIntersecting: true }, { target: far, isIntersecting: false }]);
    assert.deepEqual(drawn, ["near"]);

    stopNear();
    stopFar();
    assert.equal(observers[0].rows.size, 0);
    observers[0].report([{ target: far, isIntersecting: true }]);
    assert.deepEqual(drawn, ["near"]);
  });
});
