import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { estadoDe, ordenarDiarias, tituloDiarias, type VistaDiaria } from "@/lib/juegos/portada-diarias";

const linea = (step: number, finished = false) => ({ id: "linea", view: { step, finished } }) as unknown as VistaDiaria;
const mayor = (answers: boolean[], finished = false) => ({ id: "mayor", view: { answers, finished } }) as unknown as VistaDiaria;

describe("the state of a daily on the portada (FIL-104)", () => {
  it("a daily opened and left untouched is still new", () => {
    assert.equal(estadoDe(linea(0)), "new");
    assert.equal(estadoDe(mayor([])), "new");
    assert.equal(estadoDe(null), "new");
  });

  it("a day without a round is never offered as new (09-6)", () => {
    assert.equal(estadoDe(null, true), "none");
    assert.deepEqual(ordenarDiarias([{ id: 0, state: "none" as const }, { id: 1, state: "new" as const }]).map((item) => item.id), [1, 0]);
  });

  it("one answer makes it half played, and the end makes it played", () => {
    assert.equal(estadoDe(linea(1)), "half");
    assert.equal(estadoDe(mayor([false])), "half");
    assert.equal(estadoDe(linea(8, true)), "played");
  });

  it("what is left to play comes first, in cartel order", () => {
    const diarias = (["played", "new", "half", "new"] as const).map((state, id) => ({ id, state }));
    assert.deepEqual(ordenarDiarias(diarias).map((item) => item.id), [2, 1, 3, 0]);
  });

  it("counts the cards in the heading", () => {
    assert.equal(tituloDiarias(4, true), "Las otras cuatro");
    assert.equal(tituloDiarias(1, true), "La otra");
    assert.equal(tituloDiarias(5, false), "Las diarias");
  });
});
