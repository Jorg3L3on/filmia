import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ahoraBoton, ahoraJuegoId, juegaAhora, posterRondaAllowed, rondaFilmIds, type AhoraDiaria } from "@/lib/juegos/portada-ahora";
import type { TeTocaItem } from "@/lib/juegos/retos/store";

const diaria = (id: string, state: AhoraDiaria["state"]): AhoraDiaria => ({ id, name: id, href: `/extras/${id}`, state });
const reto = (retoId: string, started = false) =>
  ({ retoId, juego: "mayor", fromName: "Ana", initial: "A", line: "Mayor o menor · hizo 7", fromScore: 7, expiresAt: new Date("2026-12-14T00:00:00Z"), started }) satisfies TeTocaItem;

describe("juegaAhora: the four cases, in order", () => {
  it("offers the waiting reto first, even before a daily or the first-time invitation", () => {
    assert.equal(juegaAhora({ teToca: [reto("r1")], diarias: [diaria("mayor", "new")], everPlayed: true }).kind, "reto");
    assert.equal(juegaAhora({ teToca: [reto("r1")], diarias: [diaria("mayor", "new")], everPlayed: false }).kind, "reto");
  });

  it("offers the first daily still to play when no reto waits", () => {
    const ahora = juegaAhora({ teToca: [], diarias: [diaria("mayor", "played"), diaria("detalle", "new"), diaria("linea", "new")], everPlayed: true });
    assert.deepEqual(ahora, { kind: "diaria", diaria: diaria("detalle", "new") });
  });

  it("offers the half-played daily before a new one", () => {
    const ahora = juegaAhora({ teToca: [], diarias: [diaria("mayor", "new"), diaria("detalle", "played"), diaria("linea", "half")], everPlayed: true });
    assert.deepEqual(ahora, { kind: "diaria", diaria: diaria("linea", "half") });
  });

  it("closes the day when every daily is played", () => {
    const ahora = juegaAhora({ teToca: [], diarias: [diaria("mayor", "played"), diaria("linea", "played")], everPlayed: true });
    assert.deepEqual(ahora, { kind: "cerrado", diarias: [diaria("mayor", "played"), diaria("linea", "played")] });
  });

  it("invites a person who never played, with the first daily", () => {
    const ahora = juegaAhora({ teToca: [], diarias: [diaria("mayor", "new"), diaria("linea", "new")], everPlayed: false });
    assert.deepEqual(ahora, { kind: "primera", diaria: diaria("mayor", "new") });
  });

  it("names the game the card offers so the lists can leave it out", () => {
    assert.equal(ahoraJuegoId({ kind: "diaria", diaria: diaria("linea", "half") }), "linea");
    assert.equal(ahoraJuegoId({ kind: "reto", retos: [reto("r1")] }), null);
  });
});

describe("ahoraBoton: one button, Jugar, Seguir or Responder", () => {
  it("answers the oldest reto, or follows one already started", () => {
    assert.deepEqual(ahoraBoton({ kind: "reto", retos: [reto("r1"), reto("r2")] }), { label: "Responder", href: "/extras/retos/r1" });
    assert.deepEqual(ahoraBoton({ kind: "reto", retos: [reto("r1", true)] }), { label: "Seguir", href: "/extras/retos/r1" });
  });

  it("plays a new daily and follows a half-played one", () => {
    assert.deepEqual(ahoraBoton({ kind: "diaria", diaria: diaria("linea", "new") }), { label: "Jugar", href: "/extras/linea" });
    assert.deepEqual(ahoraBoton({ kind: "diaria", diaria: diaria("linea", "half") }), { label: "Seguir", href: "/extras/linea" });
    assert.deepEqual(ahoraBoton({ kind: "primera", diaria: diaria("mayor", "new") }), { label: "Jugar", href: "/extras/mayor" });
  });

  it("after every daily offers the free streak when Mayor o menor is on, else nothing", () => {
    assert.deepEqual(ahoraBoton({ kind: "cerrado", diarias: [diaria("mayor", "played")] }), { label: "Jugar racha libre", href: "/extras/mayor-o-menor" });
    assert.equal(ahoraBoton({ kind: "cerrado", diarias: [diaria("linea", "played")] }), null);
    assert.equal(ahoraBoton({ kind: "primera", diaria: null }), null);
  });

  it("every label starts with Jugar, Seguir or Responder", () => {
    for (const ahora of [
      { kind: "reto" as const, retos: [reto("r1")] },
      { kind: "diaria" as const, diaria: diaria("linea", "half") },
      { kind: "cerrado" as const, diarias: [diaria("mayor", "played")] },
    ]) {
      assert.match(ahoraBoton(ahora)!.label, /^(Jugar|Seguir|Responder)/);
    }
  });
});

describe("posters of a game's round", () => {
  it("reads the films of each daily's round", () => {
    assert.deepEqual(rondaFilmIds("mayor", { sequence: ["a", "b", "c"] }), ["a", "b", "c"]);
    assert.deepEqual(rondaFilmIds("linea", { cards: [{ catalogId: "a", year: 1990 }, { catalogId: "b", year: 2001 }] }), ["a", "b"]);
    assert.deepEqual(rondaFilmIds("detalle", { posters: [{ catalogId: "a", tmdbId: 1, x: 0, y: 0 }] }), ["a"]);
    assert.deepEqual(rondaFilmIds("reparto", { catalogId: "a", tmdbId: 1, cast: [] }), ["a"]);
  });

  it("has no film for a game without one, and survives junk", () => {
    assert.deepEqual(rondaFilmIds("cuadricula", { rows: [], cols: [] }), []);
    assert.deepEqual(rondaFilmIds("mayor", null), []);
    assert.deepEqual(rondaFilmIds("linea", { cards: "x" }), []);
  });

  it("never shows today's answer of a guess-the-film daily before it is played", () => {
    assert.equal(posterRondaAllowed({ juego: "detalle", day: "2026-12-13", today: "2026-12-13", played: false }), false);
    assert.equal(posterRondaAllowed({ juego: "reparto", day: "2026-12-13", today: "2026-12-13", played: false }), false);
    assert.equal(posterRondaAllowed({ juego: "detalle", day: "2026-12-13", today: "2026-12-13", played: true }), true);
    assert.equal(posterRondaAllowed({ juego: "detalle", day: "2026-12-12", today: "2026-12-13", played: false }), true);
  });

  it("shows today's films of a game that shows them openly", () => {
    assert.equal(posterRondaAllowed({ juego: "mayor", day: "2026-12-13", today: "2026-12-13", played: false }), true);
    assert.equal(posterRondaAllowed({ juego: "linea", day: "2026-12-13", today: "2026-12-13", played: false }), true);
  });

  it("never reads a round of a day still to come", () => {
    assert.equal(posterRondaAllowed({ juego: "mayor", day: "2026-12-14", today: "2026-12-13", played: false }), false);
  });
});
