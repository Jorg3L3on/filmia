import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { reglasIniciales } from "@/lib/juegos/grupo/reglas/bote";
import { puedeUsar } from "@/lib/juegos/grupo/reglas/comodines";
import { suena } from "@/lib/juegos/sonidos";

describe("reglas de la versión 2 (esqueleto)", () => {
  it("cada persona empieza con su Cambio y su Reto", () => {
    const reglas = reglasIniciales(["a", "b"]);
    assert.equal(puedeUsar(reglas, "a", "cambio"), true);
    assert.equal(puedeUsar(reglas, "b", "reto"), true);
    assert.equal(reglas.bote, 0);
    assert.equal(reglas.final, null);
  });
  it("los sonidos nuevos existen sin romper fuera del navegador", () => {
    assert.doesNotThrow(() => suena("resorte"));
  });
});
