import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { measureKeyboard } from "@/lib/keyboard-inset";

describe("measureKeyboard", () => {
  it("is zero without a keyboard and without visualViewport", () => {
    assert.deepEqual(measureKeyboard({ innerHeight: 714, visualViewport: { height: 714, offsetTop: 0 } }), { height: 0, inset: 0 });
    assert.deepEqual(measureKeyboard({ innerHeight: 714 }), { height: 0, inset: 0 });
  });

  it("covers the bottom when the page did not move (Android)", () => {
    assert.deepEqual(measureKeyboard({ innerHeight: 714, visualViewport: { height: 384, offsetTop: 0 } }), { height: 330, inset: 330 });
  });

  it("covers nothing once Safari slid the page up, but the room is still smaller", () => {
    assert.deepEqual(measureKeyboard({ innerHeight: 714, visualViewport: { height: 384, offsetTop: 330 } }), { height: 330, inset: 0 });
  });

  it("does not take a pinch zoom for a keyboard", () => {
    assert.deepEqual(measureKeyboard({ innerHeight: 714, visualViewport: { height: 357, offsetTop: 100, scale: 2 } }), { height: 0, inset: 0 });
  });
});
