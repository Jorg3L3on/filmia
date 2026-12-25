import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DAILY_JUEGO_IDS, JUEGOS, portadaOf, type Juego } from "@/lib/juegos/core";
import { portadaListas, temporadaDe } from "@/lib/juegos/portada";

const juego = (overrides: Partial<Juego>): Juego => ({
  id: "x",
  name: "X",
  line: "",
  status: "available",
  href: "/extras/x",
  launchedOn: null,
  seasons: null,
  ...overrides,
});

const ids = (list: Array<{ juego: Juego }>) => list.map(({ juego: item }) => item.id);

describe("portadaListas (FIL-104)", () => {
  it("puts each game in its place, always in the same order", () => {
    const listas = portadaListas(portadaOf(JUEGOS, "2026-12-25"), DAILY_JUEGO_IDS);
    assert.deepEqual(listas.diarias.map((item) => item.id), ["mayor", "detalle", "linea", "reparto", "cuadricula"]);
    assert.deepEqual(ids(listas.ritmo), ["tanda", "bingo", "muro"]);
    assert.deepEqual(ids(listas.gente), ["duelos", "grupo", "asi-le-pusieron", "a-poco-existe", "estrenos", "liga"]);
    assert.equal(listas.seasonal?.id, "quiniela");
  });

  it("a game that opens lights up where it already was: nothing moves", () => {
    const before = portadaListas(portadaOf(JUEGOS, "2026-12-25"), DAILY_JUEGO_IDS);
    const later = portadaListas(portadaOf(JUEGOS, "2027-01-18"), DAILY_JUEGO_IDS);
    assert.deepEqual(ids(later.ritmo), ids(before.ritmo));
    assert.deepEqual(ids(later.gente), ids(before.gente));
    assert.equal(before.ritmo.find((row) => row.juego.id === "bingo")?.pronto, true);
    assert.equal(later.ritmo.find((row) => row.juego.id === "bingo")?.pronto, false);
    assert.equal(later.gente.find((row) => row.juego.id === "liga")?.pronto, false);
    assert.equal(later.seasonal, null);
  });

  it("keeps the dailies in cartel order, not in JUEGOS order", () => {
    const portada = { seasonal: null, playable: [juego({ id: "b" }), juego({ id: "a" })], soon: [] };
    assert.deepEqual(portadaListas(portada, ["a", "b"]).diarias.map((item) => item.id), ["a", "b"]);
  });

  it("loses no game: each one is in exactly one place, and only a seasonal one out of season is left out", () => {
    for (const today of ["2026-11-20", "2026-12-13", "2027-01-05", "2027-02-01"]) {
      const portada = portadaOf(JUEGOS, today);
      const listas = portadaListas(portada, DAILY_JUEGO_IDS);
      const placed = [...listas.diarias.map((item) => item.id), ...ids(listas.ritmo), ...ids(listas.gente), ...(listas.seasonal ? [listas.seasonal.id] : [])];
      const expected = JUEGOS.filter((item) => item.status !== "seasonal" || item === portada.seasonal).map((item) => item.id);
      assert.deepEqual([...placed].sort(), [...expected].sort(), today);
    }
  });

  it("a game nobody placed still shows, last in Con tu gente", () => {
    const portada = { seasonal: null, playable: [juego({ id: "nuevo" }), juego({ id: "duelos" })], soon: [] };
    assert.deepEqual(ids(portadaListas(portada, []).gente), ["duelos", "nuevo"]);
  });
});

describe("temporadaDe", () => {
  it("counts the days to the ceremony, and closes a week after it", () => {
    assert.deepEqual(temporadaDe("2026-12-25"), { id: "globos-2027", ceremonyOn: "2027-01-10", year: 2027, daysLeft: 16 });
    assert.equal(temporadaDe("2027-01-10")?.daysLeft, 0);
    assert.equal(temporadaDe("2027-01-17")?.daysLeft, -7);
    assert.equal(temporadaDe("2027-01-18"), null);
  });
});
