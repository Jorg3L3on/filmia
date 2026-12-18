import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FILMIA_SHELF_VISIBLE,
  attributionLabel,
  filmiaListHref,
  initials,
  seenLabel,
  validateFilmiaListMeta,
} from "@/lib/filmia-lists/core";
import { FILMIA_SAMPLE_LISTS } from "@/lib/filmia-lists/sample";

describe("Listas de Filmia · core", () => {
  it("says who said it, or that Filmia picked it", () => {
    assert.equal(attributionLabel({ source: "DIJO", saidBy: " Ana Pérez " }), "Lo dijo Ana Pérez");
    assert.equal(attributionLabel({ source: "SELECCION", saidBy: null }), "Selección de Filmia");
    assert.equal(attributionLabel({ source: "DIJO", saidBy: "" }), "Selección de Filmia");
  });

  it("counts seen titles without passing the total", () => {
    assert.equal(seenLabel(3, 12), "Has visto 3 de 12");
    assert.equal(seenLabel(20, 12), "Has visto 12 de 12");
  });

  it("shows initials, never more than two", () => {
    assert.equal(initials("Directora de Ejemplo"), "DD");
    assert.equal(initials("ana"), "A");
  });

  it("links each list under /listas/filmia", () => {
    assert.equal(filmiaListHref("thrillers"), "/listas/filmia/thrillers");
  });

  it("refuses a «lo dijo» without person, source and https link", () => {
    assert.deepEqual(validateFilmiaListMeta({ name: "X", source: "SELECCION" }), []);
    assert.deepEqual(validateFilmiaListMeta({ name: " ", source: "DIJO", sourceUrl: "http://a.test" }), [
      "Falta el nombre de la lista.",
      "Falta quién lo dijo.",
      "Falta la fuente.",
      "Falta el enlace a la fuente (https).",
    ]);
  });

  it("ships two valid sample lists, one of each kind, keyed by the ticket", () => {
    assert.equal(FILMIA_SAMPLE_LISTS.length, 2);
    assert.deepEqual(FILMIA_SAMPLE_LISTS.map((list) => list.source).sort(), ["DIJO", "SELECCION"]);
    for (const list of FILMIA_SAMPLE_LISTS) {
      assert.deepEqual(validateFilmiaListMeta(list), []);
      assert.match(list.id, /^fil-idea45-/);
      assert.match(list.slug, /^fil-idea45-/);
    }
  });

  it("keeps the Listas shelf hidden in this step", () => {
    assert.equal(FILMIA_SHELF_VISIBLE, false);
  });
});
