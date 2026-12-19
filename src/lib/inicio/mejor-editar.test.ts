import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { agregarPie, avisoDeLugar, candidatasDe, lugaresLibres, agregaTuNumero, HASTA_AQUI, moverALugar, moverLugar, parseEditar, sameOrder, masDelAnoTitulo, siguientePagina, sumarPagina, avisoVista, sinPelicula, MAS_DEL_ANO_PAGINAS, coincide } from "./mejor-editar";

describe("Agregar y ordenar en Lo mejor del año (FIL-I85-5)", () => {
  it("reads which sheet to open from the address", () => {
    assert.equal(parseEditar("agregar"), "agregar");
    assert.equal(parseEditar(["x", "ordenar"]), "ordenar");
    assert.equal(parseEditar("otro"), null);
    assert.equal(parseEditar(undefined), null);
  });

  it("numbers the free places and says what is left", () => {
    assert.deepEqual(lugaresLibres(7), [8, 9, 10]);
    assert.deepEqual(lugaresLibres(10), []);
  });

  it("has no full list: the footer counts and the last row names the next number (FIL-I89)", () => {
    assert.equal(agregarPie(14), "14 películas · tu siguiente es el 15");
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

  it("offers what is not in the top yet, narrowed by a search that ignores accents and case", () => {
    const watched = [{ titleId: "a", name: "Guasón" }, { titleId: "b", name: "Duna" }, { titleId: "c", name: "El guardián" }];
    assert.deepEqual(candidatasDe(watched, ["b"], "").map((film) => film.titleId), ["a", "c"]);
    assert.deepEqual(candidatasDe(watched, [], "GUAS").map((film) => film.titleId), ["a"]);
    assert.deepEqual(candidatasDe(watched, [], "guardian").map((film) => film.titleId), ["c"]);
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

    it("says where a film that was just seen went", () => {
      assert.equal(avisoVista("Duna", 4), "«Duna» entró en tu número 4");
    });

    it("takes a film out of the order for «Deshacer»", () => {
      assert.deepEqual(sinPelicula(["a", "b", "c"], "b"), ["a", "c"]);
      assert.deepEqual(sinPelicula(["a"], "z"), ["a"]);
    });
  });
});
