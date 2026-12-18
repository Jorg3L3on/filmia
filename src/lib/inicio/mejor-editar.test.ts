import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { agregarPie, avisoDeLugar, candidatasDe, lugaresLibres, moverLugar, parseEditar, sameOrder } from "./mejor-editar";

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
    assert.equal(agregarPie(8), "8 de 10 · quedan 2 lugares");
    assert.equal(agregarPie(9), "9 de 10 · queda 1 lugar");
    assert.equal(agregarPie(10), "10 de 10 · tu top está completo");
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
});
