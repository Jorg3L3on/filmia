import assert from "node:assert/strict";
import { test } from "node:test";
import { groupStep, canShowResult, GROUP_MAX, isRoomFull } from "@/lib/ver-juntos/group";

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

test("FIL-141 · the room of a group always says what comes next", () => {
  const face = (answered: number, me = false, total = 24) => ({ answered, total, me });
  assert.equal(groupStep("r", [face(0, true), face(0)]).action?.label, "Entrar a deslizar");
  assert.deepEqual(groupStep("r", [face(3, true), face(24), face(24)]).action, { label: "Seguir deslizando", href: "/ver-juntos/deslizar?sala=r" });
  const alone = groupStep("r", [face(24, true), face(3)]);
  assert.equal(alone.action, null);
  assert.match(alone.note ?? "", /en cuanto termine otra persona/);
  const ready = groupStep("r", [face(24, true), face(24), face(3)]);
  assert.deepEqual(ready.action, { label: "Ver el resultado", href: "/ver-juntos/resultado?sala=r" });
  assert.match(ready.note ?? "", /Falta 1 persona/);
  assert.equal(groupStep("r", [face(24, true), face(24)]).note, "Ya terminaron todos.");
  // no cards yet is not «finished»
  assert.equal(groupStep("r", [face(0, true, 0), face(0, false, 0)]).action?.label, "Entrar a deslizar");
});
