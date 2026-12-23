import assert from "node:assert/strict";
import { test } from "node:test";
import { isYaLaViste, YA_LA_VISTE_SECTIONS } from "./ficha-vista";

test("solo una película vista cambia la ficha", () => {
  assert.equal(isYaLaViste({ kind: "MOVIE", watchedAt: new Date() }), true);
  assert.equal(isYaLaViste({ kind: "MOVIE", watchedAt: null }), false);
  assert.equal(isYaLaViste({ kind: "SERIES", watchedAt: new Date() }), false);
});

test("hay seis huecos en orden", () => {
  assert.equal(YA_LA_VISTE_SECTIONS.length, 6);
  assert.equal(YA_LA_VISTE_SECTIONS[0].label, "Tu función");
  assert.deepEqual(
    YA_LA_VISTE_SECTIONS.map((section) => section.label),
    ["Tu función", "Tú contra la crítica", "Ya los conocías", "Los tuyos", "Lo que sigue", "Si te gustó"],
  );
});
