import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mejorLibre, mejorOf, mejorResumen, podioDe, tuAno, tuMesLinea, tuYImdb } from "./mejor";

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

  it("gives the podium its three places in order and leaves a missing one empty", () => {
    assert.deepEqual(podioDe(["a", "b", "c", "d"]), [{ rank: 1, item: "a" }, { rank: 2, item: "b" }, { rank: 3, item: "c" }]);
    assert.deepEqual(podioDe(["a"]), [{ rank: 1, item: "a" }, { rank: 2, item: null }, { rank: 3, item: null }]);
  });
});

describe("Lo mejor del año, la página rediseñada (FIL-105)", () => {
  const seen = (day: string, rating: number | null = null) => ({ rating, watchedAt: new Date(`${day}T18:00:00Z`) });

  it("says the mean of your ratings with one decimal at most, and nothing when none is rated", () => {
    assert.equal(tuAno([seen("2026-07-18", 9), seen("2026-08-02", 8), seen("2026-08-09", 8)]).media, "8.3");
    assert.equal(tuAno([seen("2026-07-18", 9), seen("2026-08-02", 9)]).media, "9");
    assert.equal(tuAno([seen("2026-07-18"), { rating: null, watchedAt: null }]).media, null);
    assert.equal(mejorResumen(tuAno([seen("2026-07-18", 9), seen("2026-08-02", 8)])), "2 películas · tu nota media, 8.5");
    assert.equal(mejorResumen(tuAno([seen("2026-07-18")])), "1 película");
  });

  it("names your month only when two films share one, and breaks a tie with the latest", () => {
    const ano = tuAno([seen("2026-10-03"), seen("2026-10-11"), seen("2026-10-30"), seen("2026-07-18"), { rating: 7, watchedAt: null }]);
    assert.deepEqual(ano.mes, { corto: "Oct", nombre: "octubre", count: 3 });
    assert.equal(tuMesLinea(ano), "tu mes: 3 de las 5");
    assert.equal(tuAno([seen("2026-07-18"), seen("2026-08-02")]).mes, null);
    assert.equal(tuAno([seen("2026-03-01"), seen("2026-03-02"), seen("2026-09-01"), seen("2026-09-02")]).mes?.nombre, "septiembre");
    assert.equal(tuMesLinea(tuAno([seen("2026-07-18")])), "");
  });

  it("counts the month in Mexico City, not in UTC", () => {
    // 03:00 UTC on November 1 is still October 31 in Mexico City.
    const late = { rating: null, watchedAt: new Date("2026-11-01T03:00:00Z") };
    assert.equal(tuAno([late, seen("2026-10-11")]).mes?.nombre, "octubre");
  });

  it("matches your first ten with IMDb's list and says the place in each", () => {
    const top = Array.from({ length: 11 }, (_, index) => ({ catalogId: `c${index + 1}` }));
    const imdb = [{ catalogId: "c1", rank: 2 }, { catalogId: "c4", rank: 9 }, { catalogId: "c11", rank: 1 }, { catalogId: "x", rank: 3 }];
    const cruce = tuYImdb(2026, top, imdb);
    assert.deepEqual(cruce?.coinciden.map(({ tu, imdb: place }) => [tu, place]), [[1, 2], [4, 9]]);
    assert.equal(cruce?.title, "Coinciden en 2 de las 10 primeras");
    assert.equal(cruce?.line, "2 de tus 10 primeras también están en lo mejor de 2026 según IMDb.");
    assert.equal(cruce?.href, "/cine/mejor/2026");
    assert.equal(tuYImdb(2026, top.slice(0, 3), [{ catalogId: "c2", rank: 40 }])?.line, "Una de tus 3 primeras también está en lo mejor de 2026 según IMDb.");
  });

  it("says so when nothing matches, and hides when IMDb has no list for the year", () => {
    const top = [{ catalogId: "c1" }, { catalogId: "c2" }];
    const nada = tuYImdb(2026, top, [{ catalogId: "x", rank: 1 }, { catalogId: "y", rank: 2 }]);
    assert.equal(nada?.title, "Tu top va por su lado");
    assert.equal(nada?.line, "Ninguna de tus 2 primeras está entre las 2 mejores de 2026 según IMDb.");
    assert.equal(tuYImdb(2026, top.slice(0, 1), [{ catalogId: "c1", rank: 5 }])?.title, "Coinciden en tu número 1");
    assert.equal(tuYImdb(2026, top, []), null);
    assert.equal(tuYImdb(2026, [], [{ catalogId: "x", rank: 1 }]), null);
  });
});
