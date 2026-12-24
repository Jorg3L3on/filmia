import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { avisoDeLugar, agregaTuNumero, HASTA_AQUI, moverALugar, moverLugar, parseEditar, sameOrder, masDelAnoTitulo, siguientePagina, sumarPagina, sinPelicula, MAS_DEL_ANO_PAGINAS, coincide, esTuNumero, etiquetaCelda, metaCelda, sigueEl, topSigue } from "./mejor-editar";

describe("Agregar y ordenar en Lo mejor del año (FIL-I85-5)", () => {
  it("reads which sheet to open from the address", () => {
    assert.equal(parseEditar("agregar"), "agregar");
    assert.equal(parseEditar(["x", "ordenar"]), "ordenar");
    assert.equal(parseEditar("otro"), null);
    assert.equal(parseEditar(undefined), null);
  });

  it("has no full list: the last row names the next number (FIL-I89)", () => {
    assert.equal(agregaTuNumero(14), "Agrega tu número 15");
    assert.equal(HASTA_AQUI, "Hasta aquí tu top 10");
  });

  it("takes a film to the place that was tapped", () => {
    const order = ["a", "b", "c", "d", "e"];
    assert.deepEqual(moverALugar(order, 4, 2), ["a", "e", "b", "c", "d"]);
    assert.deepEqual(moverALugar(order, 0, 3), ["b", "c", "a", "d", "e"]);
    assert.equal(moverALugar(order, 1, 2), order);
    assert.equal(moverALugar(order, 1, 9), order);
  });

  it("moves one place and stays put at the ends", () => {
    const order = ["a", "b", "c"];
    assert.deepEqual(moverLugar(order, 2, "up"), ["a", "c", "b"]);
    assert.deepEqual(moverLugar(order, 0, "down"), ["b", "a", "c"]);
    assert.equal(moverLugar(order, 0, "up"), order);
    assert.equal(moverLugar(order, 2, "down"), order);
  });

  it("announces the new place and knows when nothing changed", () => {
    assert.equal(avisoDeLugar("Duna", 2), "Duna ahora es tu número 2");
    assert.equal(sameOrder(["a", "b"], ["a", "b"]), true);
    assert.equal(sameOrder(["a", "b"], ["b", "a"]), false);
  });

  describe("Más de {año}, cargando al bajar (FIL-I90-1)", () => {
    it("names the section after the year", () => {
      assert.equal(masDelAnoTitulo(2026), "Más de 2026");
    });

    it("asks for the next page until TMDB runs out", () => {
      assert.equal(siguientePagina(1, 20), 2);
      assert.equal(siguientePagina(3, 0), null);
      assert.equal(siguientePagina(MAS_DEL_ANO_PAGINAS, 20), null);
    });

    it("adds a page without repeating a film the popularity order moved", () => {
      const a = { tmdbId: 1 };
      const b = { tmdbId: 2 };
      const c = { tmdbId: 3 };
      assert.deepEqual(sumarPagina([a, b], [b, c]), [a, b, c]);
      assert.deepEqual(sumarPagina([], [a]), [a]);
    });

    it("narrows the listed films with the search box", () => {
      assert.equal(coincide("Amélie", "amel"), true);
      assert.equal(coincide("Duna", ""), true);
      assert.equal(coincide("Duna", "bar"), false);
    });

    it("takes a film out of the order for «Deshacer»", () => {
      assert.deepEqual(sinPelicula(["a", "b", "c"], "b"), ["a", "c"]);
      assert.deepEqual(sinPelicula(["a"], "z"), ["a"]);
    });
  });
});

describe("Agregar películas, la cuadrícula (FIL-105)", () => {
  it("names the next place on the strip and under «Tu top»", () => {
    assert.equal(sigueEl(11), "Tu siguiente lugar es el 12");
    assert.equal(topSigue(11), "11 películas · sigue el 12");
    assert.equal(topSigue(1), "1 película · sigue el 2");
    assert.equal(esTuNumero(12), "Es tu número 12");
  });

  it("tells a screen reader what a tap on a poster does", () => {
    assert.equal(etiquetaCelda({ name: "Duna", rank: 0, nueva: false, vista: true }), "Agregar Duna");
    assert.equal(etiquetaCelda({ name: "Duna", rank: 0, nueva: false, vista: false }), "Agregar Duna y marcarla como vista");
    assert.equal(etiquetaCelda({ name: "Duna", rank: 12, nueva: true, vista: true }), "Quitar Duna de tu top");
    assert.equal(etiquetaCelda({ name: "Duna", rank: 3, nueva: false, vista: true }), "Duna, ya es tu número 3");
  });

  it("writes under a poster its place, else your rating, else that you saw it, else its year", () => {
    assert.equal(metaCelda({ rank: 4, rating: 9, vista: true, year: 2026 }), "Tu número 4");
    assert.equal(metaCelda({ rank: 0, rating: 9, vista: true, year: 2026 }), "Tu nota, 9");
    assert.equal(metaCelda({ rank: 0, rating: null, vista: true, year: 2026 }), "Vista");
    assert.equal(metaCelda({ rank: 0, rating: null, vista: false, year: 2026 }), "2026");
    assert.equal(metaCelda({ rank: 0, rating: null, vista: false, year: null }), "");
  });
});
