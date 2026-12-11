import assert from "node:assert/strict";
import test from "node:test";
import { isUrgent, ringFraction, secondsLeft } from "@/lib/juegos/timer-ring";

test("the ring empties linearly and stays in 0..1", () => {
  assert.equal(ringFraction(0, 10), 1);
  assert.equal(ringFraction(5000, 10), 0.5);
  assert.equal(ringFraction(12000, 10), 0);
  assert.equal(ringFraction(-5, 10), 1);
  assert.equal(ringFraction(3000, 0), 1);
});

test("seconds left round up and reach 0 only at the end", () => {
  assert.equal(secondsLeft(0, 10), 10);
  assert.equal(secondsLeft(100, 10), 10);
  assert.equal(secondsLeft(9999, 10), 1);
  assert.equal(secondsLeft(10000, 10), 0);
});

test("the last 3 seconds are urgent; no time and time-up are not", () => {
  assert.equal(isUrgent(6999, 10), false);
  assert.equal(isUrgent(7000, 10), true);
  assert.equal(isUrgent(9999, 10), true);
  assert.equal(isUrgent(10000, 10), false);
  assert.equal(isUrgent(100, 0), false);
  assert.equal(isUrgent(0, 5), false);
  assert.equal(isUrgent(2000, 5), true);
});
