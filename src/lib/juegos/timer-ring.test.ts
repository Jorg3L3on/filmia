import assert from "node:assert/strict";
import test from "node:test";
import { isUrgent, ringFraction, ringTickAngles, secondsLeft, tickSpent } from "@/lib/juegos/timer-ring";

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

test("one second mark per second, clockwise from the top", () => {
  assert.deepEqual(ringTickAngles(4), [0, 90, 180, 270]);
  assert.equal(ringTickAngles(10).length, 10);
  assert.equal(ringTickAngles(10)[1], 36);
  assert.deepEqual(ringTickAngles(0), []);
});

test("a mark is spent once the ring has emptied past it", () => {
  // 10 s: the mark at the top (0) is the last to go; the one at 36° goes after 1 s.
  assert.equal(tickSpent(9, 0, 10), false);
  assert.equal(tickSpent(9, 1001, 10), true);
  assert.equal(tickSpent(1, 8999, 10), false);
  assert.equal(tickSpent(1, 9001, 10), true);
  assert.equal(tickSpent(0, 9999, 10), false);
  assert.equal(tickSpent(0, 10000, 10), true);
});
