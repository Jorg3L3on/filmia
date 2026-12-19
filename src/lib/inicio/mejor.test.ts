import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mejorLibre, mejorOf, podioOrder } from "./mejor";

const film = (n: number) => ({ titleId: `t${n}`, name: `Película ${n}`, posterPath: `/p${n}.jpg` });
const films = (count: number) => Array.from({ length: count }, (_, index) => film(index + 1));

describe("Lo mejor del año en Inicio (FIL-I85-4)", () => {
  it("shows the number one and places 2 to 9, only the films there are", () => {
    const mejor = mejorOf({ year: 2026, top: { listId: "l1", films: films(7) }, watchedCount: 14 });
    assert.equal(mejor.kind, "top");
    if (mejor.kind !== "top") return;
    assert.equal(mejor.title, "Lo mejor de 2026");
    assert.equal(mejor.line, "7 películas, en tu orden");
    assert.equal(mejor.first.titleId, "t1");
    assert.deepEqual(mejor.lugares.map((lugar) => [lugar.rank, lugar.film.titleId]), [[2, "t2"], [3, "t3"], [4, "t4"], [5, "t5"], [6, "t6"], [7, "t7"]]);
    assert.equal(mejor.mas, 0);
    assert.equal(mejor.invitacion, "¿Viste otra buena? Súmala");
    assert.equal(mejor.listHref, "/listas/l1");
    assert.equal(mejor.addHref, "/listas/l1?editar=agregar");
    assert.equal(mejor.orderHref, "/listas/l1?editar=ordenar");
  });

  it("with 12 films shows «+3» and no more nudge", () => {
    const mejor = mejorOf({ year: 2026, top: { listId: "l1", films: films(12) }, watchedCount: 20 });
    assert.equal(mejor.kind === "top" ? mejor.line : null, "12 películas, en tu orden");
    assert.equal(mejor.kind === "top" ? mejor.lugares.length : null, 8);
    assert.equal(mejor.kind === "top" ? mejor.mas : null, 3);
    assert.equal(mejor.kind === "top" ? mejor.invitacion : "x", null);
  });

  it("with exactly nine there is no «+N» yet", () => {
    const mejor = mejorOf({ year: 2026, top: { listId: "l1", films: films(9) }, watchedCount: 9 });
    assert.equal(mejor.kind === "top" ? mejor.mas : null, 0);
    assert.equal(mejor.kind === "top" ? mejor.lugares.length : null, 8);
  });

  it("invites to start it when there is no top, or it is empty", () => {
    const none = mejorOf({ year: 2026, top: null, watchedCount: 0 });
    assert.deepEqual([none.kind, none.kind === "invita" ? none.boton : null, none.kind === "invita" ? none.href : null], ["invita", "Empezar mi top", "/cine/mejor/2026"]);
    assert.match(none.kind === "invita" ? none.line : "", /Marca como vistas las películas de 2026/);
    const some = mejorOf({ year: 2026, top: { listId: "l1", films: [] }, watchedCount: 4 });
    assert.deepEqual([some.kind, some.kind === "invita" ? some.boton : null], ["invita", "Armar mi top"]);
    assert.match(some.kind === "invita" ? some.line : "", /Has visto 4 películas de 2026/);
  });

  it("names the first free place and what is left", () => {
    assert.deepEqual(mejorLibre(7), { rank: 8, title: "Tu número 8 sigue libre", line: "Te faltan 3 para cerrar tu top 10" });
    assert.equal(mejorLibre(9)?.line, "Te falta 1 para cerrar tu top 10");
    assert.equal(mejorLibre(10), null);
  });

  it("draws the podium as 2, 1, 3 and leaves a missing place empty", () => {
    assert.deepEqual(podioOrder(["a", "b", "c", "d"]), [{ rank: 2, item: "b" }, { rank: 1, item: "a" }, { rank: 3, item: "c" }]);
    assert.deepEqual(podioOrder(["a"]), [{ rank: 2, item: null }, { rank: 1, item: "a" }, { rank: 3, item: null }]);
  });
});
