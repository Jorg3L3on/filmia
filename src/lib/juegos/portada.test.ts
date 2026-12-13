import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DAILY_JUEGO_IDS, JUEGOS, portadaOf, type Juego } from "@/lib/juegos/core";
import { portadaListas } from "@/lib/juegos/portada";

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

describe("portadaListas (FIL-IDEA37 paso 1)", () => {
  it("splits the playable games into Las diarias, Esta semana and Con tu grupo", () => {
    const portada = {
      seasonal: null,
      playable: [juego({ id: "tanda" }), juego({ id: "mayor" }), juego({ id: "duelos" }), juego({ id: "grupo" }), juego({ id: "detalle" })],
      soon: [],
    };
    const listas = portadaListas(portada, ["mayor", "detalle"]);
    assert.deepEqual(listas.diarias.map((item) => item.id), ["mayor", "detalle"]);
    assert.deepEqual(listas.semana.map((item) => item.id), ["tanda", "duelos"]);
    assert.deepEqual(listas.grupo.map((item) => item.id), ["grupo"]);
  });

  it("keeps the dailies in cartel order, not in JUEGOS order", () => {
    const portada = { seasonal: null, playable: [juego({ id: "b" }), juego({ id: "a" })], soon: [] };
    assert.deepEqual(portadaListas(portada, ["a", "b"]).diarias.map((item) => item.id), ["a", "b"]);
  });

  it("loses no game: every playable, seasonal and coming game lands in exactly one place", () => {
    for (const today of ["2026-11-20", "2026-12-13", "2027-01-05", "2027-02-01"]) {
      const portada = portadaOf(JUEGOS, today);
      const listas = portadaListas(portada, DAILY_JUEGO_IDS);
      const placed = [...listas.diarias, ...listas.semana, ...listas.grupo, ...(listas.linea.seasonal ? [listas.linea.seasonal] : []), ...listas.linea.soon].map((item) => item.id);
      const expected = [...portada.playable, ...(portada.seasonal ? [portada.seasonal] : []), ...portada.soon].map((item) => item.id);
      assert.deepEqual([...placed].sort(), [...expected].sort(), today);
      assert.equal(new Set(placed).size, placed.length, today);
    }
  });

  it("orders the coming games by launch date, undated last", () => {
    const portada = {
      seasonal: null,
      playable: [],
      soon: [juego({ id: "sin", launchedOn: null }), juego({ id: "feb", launchedOn: "2027-02-01" }), juego({ id: "ene", launchedOn: "2027-01-04" })],
    };
    assert.deepEqual(portadaListas(portada, []).linea.soon.map((item) => item.id), ["ene", "feb", "sin"]);
  });
});
