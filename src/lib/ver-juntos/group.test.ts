import assert from "node:assert/strict";
import { test } from "node:test";
import { canShowResult, GROUP_MAX, isRoomFull } from "@/lib/ver-juntos/group";

test("a room of two is full at two, a group room at six", () => {
  assert.equal(isRoomFull(1, 2), false);
  assert.equal(isRoomFull(2, 2), true);
  assert.equal(isRoomFull(5, GROUP_MAX), false);
  assert.equal(isRoomFull(6, GROUP_MAX), true);
  assert.equal(isRoomFull(7, 99), true);
});

test("the result opens when two people finished", () => {
  assert.equal(canShowResult([{ finished: true }, { finished: false }, { finished: false }]), false);
  assert.equal(canShowResult([{ finished: true }, { finished: true }, { finished: false }]), true);
});
