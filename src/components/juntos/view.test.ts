import assert from "node:assert/strict";
import { test } from "node:test";
import { juntosHref, togglePerson } from "./view";

const people = ["ana", "paco", "luz"];

test("FIL-141 · quick taps add up and the address keeps the order of Miembros", () => {
  const without = togglePerson(people, "ana", people);
  assert.deepEqual(without, ["paco", "luz"]);
  assert.deepEqual(togglePerson(without, "luz", people), ["paco"]);
  assert.deepEqual(togglePerson(["luz"], "ana", people), ["ana", "luz"]);
});

test("FIL-141 · the last person stays: nobody watching is not a view", () => {
  assert.deepEqual(togglePerson(["ana"], "ana", people), ["ana"]);
});

test("FIL-141 · the address only carries what differs from the default", () => {
  assert.equal(juntosHref("l1", { watching: ["ana", "paco"], filter: "todas", anyPlatform: false }), "/listas/l1/juntos?ven=ana%2Cpaco");
  assert.equal(juntosHref("l1", { watching: ["ana"], filter: "nuevas", anyPlatform: true }), "/listas/l1/juntos?ven=ana&filtro=nuevas&plataformas=todas");
});
