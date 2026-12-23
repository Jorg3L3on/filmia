import assert from "node:assert/strict";
import { test } from "node:test";
import { isYaLaViste, YA_LA_VISTE_SECTIONS } from "./ficha-vista";

test("solo una película vista cambia la ficha", () => {
  assert.equal(isYaLaViste({ kind: "MOVIE", watchedAt: new Date() }), true);
  assert.equal(isYaLaViste({ kind: "MOVIE", watchedAt: null }), false);
  assert.equal(isYaLaViste({ kind: "SERIES", watchedAt: new Date() }), false);
});

test("hay cinco huecos en orden", () => {
  assert.equal(YA_LA_VISTE_SECTIONS.length, 5);
  assert.equal(YA_LA_VISTE_SECTIONS[0].label, "Tu función");
});
