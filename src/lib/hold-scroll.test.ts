import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { HOLD_MAX_MS, HOLD_STILL_MS, holdScroll, isHoldingScroll, releaseScroll, type ScrollHost } from "@/lib/hold-scroll";

const FRAME_MS = 16;

/** A page `height` tall that only moves when told to, with frames run by hand. */
const page = (scrollY = 0, height = Infinity) => {
  let now = 0;
  let frames: FrameRequestCallback[] = [];
  const events = new EventTarget();
  const state = { scrollY, height };
  const host = {
    get scrollY() {
      return state.scrollY;
    },
    performance: { now: () => now },
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    requestAnimationFrame: (callback: FrameRequestCallback) => frames.push(callback),
    scrollTo: (_x: number, y: number) => {
      state.scrollY = Math.min(y, state.height);
    },
  } as unknown as ScrollHost;
  return {
    host,
    state,
    user: (type: string) => events.dispatchEvent(new Event(type)),
    run: (ms: number) => {
      for (const end = now + ms; now < end; ) {
        now += FRAME_MS;
        const due = frames;
        frames = [];
        for (const callback of due) callback(now);
      }
    },
  };
};

describe("holdScroll", () => {
  afterEach(releaseScroll);

  it("a new page stays at the top when Safari puts the list's height back", () => {
    const { host, state, run } = page();
    holdScroll(() => 0, HOLD_MAX_MS, host);
    run(50);
    state.scrollY = 1200;
    run(FRAME_MS);
    assert.equal(state.scrollY, 0);
  });

  it("lets go once the page has been still, counting from the last move", () => {
    const { host, state, run } = page();
    holdScroll(() => 0, HOLD_MAX_MS, host);
    run(HOLD_STILL_MS - 100);
    state.scrollY = 1200;
    run(HOLD_STILL_MS - 100);
    assert.equal(isHoldingScroll(), true);
    run(200);
    assert.equal(isHoldingScroll(), false);
    state.scrollY = 900;
    run(100);
    assert.equal(state.scrollY, 900);
  });

  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) {
    it(`the user wins at once (${type})`, () => {
      const { host, state, run, user } = page();
      holdScroll(() => 0, HOLD_MAX_MS, host);
      run(50);
      user(type);
      state.scrollY = 300;
      run(100);
      assert.equal(state.scrollY, 300);
      assert.equal(isHoldingScroll(), false);
    });
  }

  it("ends at its limit even while something keeps moving the page", () => {
    const { host, state, run } = page();
    holdScroll(() => 0, HOLD_STILL_MS, host);
    for (let ms = 0; ms <= HOLD_STILL_MS; ms += 50) {
      state.scrollY += 40;
      run(50);
    }
    assert.equal(isHoldingScroll(), false);
    state.scrollY = 300;
    run(100);
    assert.equal(state.scrollY, 300);
  });

  it("the next page replaces the hold of the one before", () => {
    const { host, state, run } = page();
    holdScroll(() => 4000, HOLD_MAX_MS, host);
    run(50);
    assert.equal(state.scrollY, 4000);
    holdScroll(() => 0, HOLD_MAX_MS, host);
    run(100);
    assert.equal(state.scrollY, 0);
    assert.equal(isHoldingScroll(), true);
  });

  it("waits for a list that is still loading, and gives up in the end", () => {
    const { host, state, run } = page(0, 500);
    holdScroll(() => 4000, HOLD_MAX_MS, host);
    run(2000);
    assert.equal(state.scrollY, 500);
    state.height = 9000;
    run(50);
    assert.equal(state.scrollY, 4000);
    state.height = 500;
    run(HOLD_MAX_MS);
    assert.equal(isHoldingScroll(), false);
  });
});
