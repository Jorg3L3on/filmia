import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { currentCategory, currentPair, GRUPO_DEFAULT_CATEGORY_IDS, type GrupoDecks, type GrupoFilm } from "@/lib/juegos/grupo/core";
import {
  advance,
  apply,
  hayPartida,
  leave,
  MAYOR_SALA_ID,
  mayorEnSala,
  premiosDe,
  publico,
  skip,
  start,
  TIEMPOS,
  usadosDe,
  view,
  type Accion,
  type Estado,
  type Vista,
} from "@/lib/juegos/grupo/sala";
import type { Butaca } from "@/lib/juegos/sala/contrato";

/**
 * Mayor o menor behind the room's contract (FIL-124). The rules themselves are told in
 * `reglas.test.ts`; here it is who may move, what each clock does and what each screen is sent.
 */

const T0 = 1_800_000_000_000;

const film = (id: string, value: number): GrupoFilm => ({ id, name: `Película ${id}`, year: 2000, posterPath: `/${id}.jpg`, posterAmbient: null, value });
/** Numbers far apart, up and down, and none repeated: a secret number is never mistaken for another. */
const deck = (prefix: string, base: number, count = 40) => Array.from({ length: count }, (_, index) => film(`${prefix}${index}`, base + (index % 2 === 0 ? 5000 + index * 7 : 100 + index * 7)));
const decks = (): GrupoDecks => Object.fromEntries(GRUPO_DEFAULT_CATEGORY_IDS.map((id, index) => [id, deck(id.slice(0, 2), (index + 1) * 100_000)]));

const butacas = (n: number): Butaca[] => ["Ana", "Beto", "Caro", "Dani", "Eli", "Fer", "Gabi", "Hugo"].slice(0, n).map((nombre, index) => ({ id: `b${index + 1}`, nombre, critter: index + 1, seat: index }));

const abre = (n = 3, seed = 7) => start(butacas(n), seed, { decks: decks() }, T0);

const turno = (estado: Estado) => estado.g.players[estado.g.turn]!.id;
const otro = (estado: Estado) => estado.g.players.find((player) => player.id !== turno(estado))!.id;
const verdad = (estado: Estado) => {
  const [izquierda, derecha] = currentPair(estado.g)!;
  return derecha.value > izquierda.value ? ("higher" as const) : ("lower" as const);
};
const alReves = (guess: "higher" | "lower") => (guess === "higher" ? ("lower" as const) : ("higher" as const));

const hace = (estado: Estado, accion: Omit<Accion, "n"> & Record<string, unknown>, now: number, seat = turno(estado)) => apply(estado, seat, { ...accion, n: estado.n }, now);

/** Up to the first question, by the turn player's own taps. */
const aPregunta = (estado: Estado, now = T0 + 100) => {
  let actual = estado;
  for (let vuelta = 0; vuelta < 4 && actual.g.phase !== "ask"; vuelta += 1) actual = hace(actual, { t: "empieza" }, now);
  assert.equal(actual.g.phase, "ask");
  return actual;
};

/** The number landed: the clock that moves the reveal on its own starts here. */
const visto = (estado: Estado) => {
  assert.equal(estado.cae, true);
  assert.equal(advance(estado, estado.hasta! - 1), estado);
  const despues = advance(estado, estado.hasta!);
  assert.deepEqual([despues.cae, despues.n, despues.g], [false, estado.n, estado.g], "the same step, landed");
  return despues;
};

const mesa = (vista: Vista) => {
  assert.equal(vista.paso, "mesa");
  return vista as Extract<Vista, { paso: "mesa" }>;
};

const RELOJES = new Set(["reloj", "tiempo", "revela"]);

/** What a screen is sent never holds a number that is still hidden. */
const sinSecretos = (estado: Estado) => {
  const g = estado.g;
  if (g.phase === "end") return;
  const id = currentCategory(g);
  const at = g.cursor[id] ?? 0;
  const vistas = [view(estado, { tipo: "pantalla" }), ...g.players.map((player) => view(estado, { tipo: "butaca", id: player.id }))];
  for (const vista of vistas) {
    const m = mesa(vista);
    assert.deepEqual(Object.keys(m.estado.decks), [id], "only the category on the table travels");
    const enviado = m.estado.decks[id]!;
    // The clocks are moments, long numbers where any other could be read by chance.
    const texto = JSON.stringify(vista, (clave, valor: unknown) => (RELOJES.has(clave) ? null : valor));
    for (const momento of [m.revela, m.tiempo?.hasta]) assert.ok(momento == null || Number.isInteger(momento), "a moment is a whole millisecond");
    const real = g.decks[id]!;
    const desde = g.phase === "reveal" ? at + 2 : at + 1;
    for (let index = desde; index < real.length; index += 1) {
      assert.ok((enviado[index]?.value ?? 0) === 0, `film ${index} keeps its number while hidden`);
      assert.ok(!texto.includes(String(real[index]!.value)), `the hidden number of film ${index} is nowhere in the view`);
    }
    for (const otra of g.categories) {
      if (otra === id) continue;
      for (const oculta of (g.decks[otra] ?? []).slice((g.cursor[otra] ?? 0) + 1)) assert.ok(!texto.includes(String(oculta.value)), "nor is a number of another category");
    }
    // The pair on the table is the real one.
    assert.deepEqual(
      currentPair(m.estado)?.map((each) => each.id),
      currentPair(g)?.map((each) => each.id),
    );
    assert.deepEqual([m.estado.plays, m.estado.scores, m.estado.shown], [[], [], []]);
  }
};

const azar = (seed: number) => {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
};

/** A whole partida: people answer, decide, use wildcards, let clocks run out; a few leave. */
const partida = (n: number, seed: number, conSalidas = false) => {
  const r = azar(seed);
  let estado = start(butacas(n), seed, { decks: decks() }, T0);
  let now = T0;
  let pasos = 0;
  const vistos = { decide: 0, rebote: 0, tiempo: 0, cambio: 0, reto: 0, bytes: 0 };
  while (estado.g.phase !== "end") {
    pasos += 1;
    assert.ok(pasos < 4000, "the partida ends");
    sinSecretos(estado);
    vistos.bytes = Math.max(vistos.bytes, JSON.stringify(estado).length);
    assert.deepEqual(JSON.parse(JSON.stringify(estado)), estado, "the state survives JSON");
    assert.ok(estado.hasta != null && estado.hasta > now, "every step has a clock still to run");
    const g = estado.g;
    const tiro = r();
    now += 300 + Math.floor(r() * 900);
    let sigue: Estado;
    if (conSalidas && tiro < 0.01 && g.players.length > 1) {
      sigue = leave(estado, g.players[Math.floor(r() * g.players.length)]!.id, now);
    } else if (estado.cae) {
      // The number is climbing: nobody presses anything, not even the organizer.
      for (const t of ["sigo", "planto", "sigue"] as const) assert.equal(hace(estado, { t }, now), estado);
      assert.equal(skip(estado, now), estado);
      assert.deepEqual([view(estado, { tipo: "pantalla" }).sigue, view(estado, { tipo: "pantalla" }).reloj], [null, null]);
      now = Math.max(now, estado.hasta!);
      sigue = advance(estado, now);
      assert.equal(sigue.n, estado.n);
      estado = sigue;
      continue;
    } else if (tiro < 0.12) {
      // Nobody touches anything: the clock moves the room.
      assert.equal(advance(estado, estado.hasta! - 1), estado, "not before its time");
      now = estado.hasta!;
      if (g.phase === "ask") vistos.tiempo += 1;
      sigue = advance(estado, now);
    } else if (g.phase === "intro" || g.phase === "turn") {
      sigue = tiro < 0.5 ? hace(estado, { t: "empieza" }, now) : skip(estado, now);
    } else if (g.phase === "ask") {
      const vista = mesa(view(estado, { tipo: "butaca", id: turno(estado) }));
      if (g.steal > 0) vistos.rebote += 1;
      if (vista.cambio && tiro < 0.3) {
        vistos.cambio += 1;
        sigue = hace(estado, { t: "cambio" }, now);
        assert.equal(sigue.hasta, now + TIEMPOS.responde, "another film, a whole clock");
      } else if (tiro < 0.36 && !g.players[g.turn]!.dueled && g.steal === 0 && !g.duel && g.players.length > 1) {
        const con = hace(estado, { t: "reto", rival: otro(estado) }, now);
        if (con !== estado) {
          vistos.reto += 1;
          assert.equal(con.hasta, estado.hasta, "a challenge does not buy time");
        }
        sigue = con === estado ? hace(estado, { t: "responde", guess: verdad(estado) }, now) : con;
      } else {
        sigue = hace(estado, { t: "responde", guess: r() < 0.72 ? verdad(estado) : alReves(verdad(estado)) }, now);
      }
    } else {
      const vista = mesa(view(estado, { tipo: "pantalla" }));
      if (vista.decide) {
        vistos.decide += 1;
        assert.equal(vista.sigue, null, "the organizer never decides for someone");
        assert.equal(skip(estado, now), estado);
        assert.equal(hace(estado, { t: "sigue" }, now), estado);
        sigue = hace(estado, { t: tiro < 0.6 ? "sigo" : "planto" }, now);
      } else {
        assert.equal(hace(estado, { t: "sigo" }, now), estado, "nothing to push");
        assert.equal(hace(estado, { t: "planto" }, now), estado, "nothing to bank");
        sigue = tiro < 0.6 ? hace(estado, { t: "sigue" }, now) : skip(estado, now);
      }
    }
    assert.notEqual(sigue, estado, `a move in «${g.phase}» counts`);
    assert.ok(sigue.n > estado.n, "every change is counted");
    estado = sigue;
  }
  return { estado, vistos, now };
};

describe("Mayor o menor en sala", () => {
  it("starts with a seat per player, the seats' own ids, and a clock on the category card", () => {
    const estado = abre(3);
    assert.deepEqual(
      estado.g.players.map((player) => [player.id, player.name, player.critter, player.seat]),
      butacas(3).map((seat) => [seat.id, seat.nombre, seat.critter, seat.seat]),
    );
    assert.equal(estado.g.mode, "bote");
    assert.equal(estado.g.phase, "intro");
    assert.deepEqual([estado.hasta, estado.total], [T0 + TIEMPOS.categoria, TIEMPOS.categoria]);
    assert.deepEqual(estado.g.categories, [...GRUPO_DEFAULT_CATEGORY_IDS]);
  });

  it("plays whole partidas by the contract alone, with two, three and eight people", () => {
    const suma = { decide: 0, rebote: 0, tiempo: 0, cambio: 0, reto: 0 };
    for (const [n, seed] of [
      [2, 11],
      [3, 12],
      [3, 13],
      [5, 14],
      [8, 15],
    ] as const) {
      const { estado, vistos } = partida(n, seed);
      for (const clave of Object.keys(suma) as (keyof typeof suma)[]) suma[clave] += vistos[clave];
      assert.equal(estado.hasta, null, "at the end the clock stops");
      const vista = view(estado, { tipo: "pantalla" });
      assert.equal(vista.fin, true);
      assert.equal(vista.paso, "final");
      if (vista.paso !== "final") continue;
      assert.deepEqual(vista.tabla.map((fila) => fila.id).sort(), butacas(n).map((seat) => seat.id).sort(), "one award for each person");
      assert.ok(vista.tabla.every((fila, index) => index === 0 || vista.tabla[index - 1]!.puntos >= fila.puntos), "most points first");
      assert.ok(vista.ganadores.length >= 1 && vista.tabla[0]!.lugar === 1);
      assert.deepEqual(vista.tabla.map((fila) => fila.puntos).sort(), estado.g.players.map((player) => player.points).sort());
      assert.equal(advance(estado, T0 * 2), estado, "and nothing moves after it");
    }
    // The partidas above went through every kind of step.
    for (const [clave, veces] of Object.entries(suma)) assert.ok(veces > 0, `no partida had «${clave}»`);
  });

  it("only whoever has the turn moves the game", () => {
    const pregunta = aPregunta(abre(3));
    const ajeno = otro(pregunta);
    for (const accion of [{ t: "responde", guess: verdad(pregunta) }, { t: "cambio" }, { t: "reto", rival: turno(pregunta) }, { t: "empieza" }] as const) {
      assert.equal(hace(pregunta, accion, T0 + 500, ajeno), pregunta);
    }
    assert.equal(hace(pregunta, { t: "responde", guess: verdad(pregunta) }, T0 + 500, "nadie"), pregunta);
    const cayendo = hace(pregunta, { t: "responde", guess: verdad(pregunta) }, T0 + 500);
    assert.equal(cayendo.g.phase, "reveal");
    assert.equal(hace(cayendo, { t: "planto" }, T0 + 900), cayendo, "not while the number climbs");
    const acierto = visto(cayendo);
    const luego = acierto.revela! + 400;
    assert.equal(mesa(view(acierto, { tipo: "pantalla" })).decide, true);
    for (const t of ["sigo", "planto", "sigue"] as const) assert.equal(hace(acierto, { t }, luego, ajeno), acierto);
    assert.notEqual(hace(acierto, { t: "planto" }, luego), acierto);
  });

  it("ignores a tap drawn for another step, a late one and anything that is not an action", () => {
    const pregunta = aPregunta(abre(2));
    const quien = turno(pregunta);
    const guess = verdad(pregunta);
    assert.equal(apply(pregunta, quien, { t: "responde", guess, n: pregunta.n - 1 }, T0 + 500), pregunta);
    assert.equal(apply(pregunta, quien, { t: "responde", guess, n: pregunta.n }, pregunta.hasta!), pregunta, "the clock already ran out");
    for (const basura of [null, "responde", 7, {}, { t: "responde" }, { t: "responde", n: pregunta.n }, { t: "responde", n: pregunta.n, guess: "igual" }, { t: "reto", n: pregunta.n }, { t: "otra", n: pregunta.n }]) {
      assert.equal(apply(pregunta, quien, basura, T0 + 500), pregunta);
    }
    const respondida = apply(pregunta, quien, { t: "responde", guess, n: pregunta.n }, T0 + 500);
    // The same tap sent twice lands once.
    assert.equal(apply(respondida, quien, { t: "responde", guess, n: pregunta.n }, T0 + 600), respondida);
  });

  it("a question nobody answers is a miss, and the turn goes on by itself", () => {
    const pregunta = aPregunta(abre(3));
    const quien = turno(pregunta);
    assert.equal(advance(pregunta, pregunta.hasta! - 1), pregunta);
    const fallo = visto(advance(pregunta, pregunta.hasta!));
    assert.equal(fallo.g.phase, "reveal");
    assert.equal(fallo.g.last?.ok, false);
    assert.equal(mesa(view(fallo, { tipo: "pantalla" })).decide, false);
    assert.equal(fallo.hasta, fallo.revela! + TIEMPOS.mira);
    const despues = advance(fallo, fallo.hasta!);
    assert.notEqual(despues.g.phase, "reveal");
    assert.notEqual(turno(despues), quien, "the turn passed");
  });

  it("a pot nobody decides on is banked when its clock runs out", () => {
    const pregunta = aPregunta(abre(3));
    const quien = turno(pregunta);
    const cayendo = hace(pregunta, { t: "responde", guess: verdad(pregunta) }, T0 + 500);
    const bote = cayendo.g.turnPoints;
    assert.ok(bote > 0);
    assert.ok(cayendo.revela != null && cayendo.revela > T0 + 500, "the number takes its time to land");
    assert.equal(cayendo.hasta, cayendo.revela);
    const acierto = visto(cayendo);
    assert.equal(acierto.hasta, acierto.revela! + TIEMPOS.decide);
    const guardado = advance(acierto, acierto.hasta!);
    assert.equal(guardado.g.players.find((player) => player.id === quien)!.points, bote);
    assert.notEqual(turno(guardado), quien);
    // A room nobody looked at for a while catches up in one go.
    assert.deepEqual(advance(cayendo, acierto.hasta!).g, guardado.g);
  });

  it("«Sigo» keeps the turn and the pot at stake; «Me planto» keeps the points", () => {
    const pregunta = aPregunta(abre(3));
    const quien = turno(pregunta);
    const acierto = visto(hace(pregunta, { t: "responde", guess: verdad(pregunta) }, T0 + 500));
    const luego = acierto.revela! + 2000;
    const sigo = hace(acierto, { t: "sigo" }, luego);
    assert.equal(sigo.g.phase, "ask");
    assert.equal(turno(sigo), quien);
    assert.equal(sigo.g.turnPoints, acierto.g.turnPoints);
    assert.equal(sigo.hasta, luego + TIEMPOS.responde);
    const planto = hace(acierto, { t: "planto" }, luego);
    assert.equal(planto.g.players.find((player) => player.id === quien)!.points, acierto.g.turnPoints);
  });

  it("the organizer's button skips the cards and the look at an answer, never a question", () => {
    const inicio = abre(3);
    assert.equal(view(inicio, { tipo: "pantalla" }).sigue, "Empezar");
    assert.equal(view(inicio, { tipo: "butaca", id: otro(inicio) }).sigue, "Empezar");
    assert.equal(view(inicio, { tipo: "butaca", id: turno(inicio) }).sigue, null, "whoever plays has their own button");
    const saltada = skip(inicio, T0 + 50);
    assert.notEqual(saltada.g.phase, "intro");
    const pregunta = aPregunta(inicio);
    assert.equal(view(pregunta, { tipo: "pantalla" }).sigue, null);
    assert.equal(skip(pregunta, T0 + 200), pregunta);
    const cayendo = hace(pregunta, { t: "responde", guess: alReves(verdad(pregunta)) }, T0 + 500);
    assert.equal(view(cayendo, { tipo: "pantalla" }).sigue, null, "not while the number climbs");
    assert.equal(skip(cayendo, T0 + 900), cayendo);
    const fallo = visto(cayendo);
    assert.equal(view(fallo, { tipo: "pantalla" }).sigue, "Seguir");
    assert.notEqual(skip(fallo, fallo.revela! + 300), fallo);
  });

  it("sends the hidden number to nobody until the answer is in", () => {
    const pregunta = aPregunta(abre(3));
    sinSecretos(pregunta);
    const [, oculta] = currentPair(pregunta.g)!;
    const antes = currentPair(mesa(view(pregunta, { tipo: "butaca", id: turno(pregunta) })).estado)!;
    assert.equal(antes[1].id, oculta.id);
    assert.equal(antes[1].value, 0);
    const respondida = hace(pregunta, { t: "responde", guess: verdad(pregunta) }, T0 + 500);
    sinSecretos(respondida);
    const despues = currentPair(mesa(view(respondida, { tipo: "pantalla" })).estado)!;
    assert.equal(despues[1].value, oculta.value, "then it shows");
  });

  it("the shared screen reads the question's clock from the table; a phone gets it as its own", () => {
    const pregunta = aPregunta(abre(2));
    const pantalla = mesa(view(pregunta, { tipo: "pantalla" }));
    const telefono = mesa(view(pregunta, { tipo: "butaca", id: turno(pregunta) }));
    assert.equal(pantalla.reloj, null);
    assert.deepEqual(pantalla.tiempo, { hasta: pregunta.hasta, total: TIEMPOS.responde });
    assert.deepEqual(telefono.reloj, pantalla.tiempo);
    assert.equal(telefono.turno, turno(pregunta));
    assert.deepEqual([pantalla.juega, telefono.juega, pantalla.juego], [false, true, MAYOR_SALA_ID]);
    assert.equal(view(pregunta, { tipo: "butaca", id: "tarde" }).juega, false, "whoever sat down mid-partida only watches");
  });

  it("when whoever plays leaves, the turn passes with a whole clock; a watcher leaving changes nobody's time", () => {
    const pregunta = aPregunta(abre(3));
    const quien = turno(pregunta);
    const mira = otro(pregunta);
    const sinMiron = leave(pregunta, mira, T0 + 4000);
    assert.deepEqual([sinMiron.g.players.length, turno(sinMiron), sinMiron.hasta], [2, quien, pregunta.hasta]);
    const sinJugador = leave(pregunta, quien, T0 + 4000);
    assert.equal(sinJugador.g.players.length, 2);
    assert.ok(!sinJugador.g.players.some((player) => player.id === quien));
    assert.ok(sinJugador.hasta! > pregunta.hasta!, "the next one does not inherit a clock half run");
    assert.equal(leave(pregunta, "nadie", T0 + 4000), pregunta);
  });

  it("leaving with a hit on screen keeps its pot, and the last person leaving ends the partida", () => {
    const pregunta = aPregunta(abre(2));
    const quien = turno(pregunta);
    const queda = otro(pregunta);
    const acierto = hace(pregunta, { t: "responde", guess: verdad(pregunta) }, T0 + 500);
    const solo = leave(acierto, quien, T0 + 900);
    assert.deepEqual(
      solo.g.players.map((player) => player.id),
      [queda],
    );
    assert.notEqual(solo.g.phase, "reveal");
    const fin = leave(solo, queda, T0 + 1500);
    assert.equal(fin.g.phase, "end");
    assert.equal(view(fin, { tipo: "pantalla" }).fin, true);
    assert.equal(leave(fin, queda, T0 + 2000), fin);
  });

  it("holds a partida through people leaving at any moment", () => {
    for (const seed of [21, 22, 23, 24]) {
      const { estado } = partida(5, seed, true);
      const vista = view(estado, { tipo: "pantalla" });
      assert.equal(vista.paso, "final");
      if (vista.paso === "final") assert.equal(vista.tabla.length, estado.g.players.length);
    }
  });

  it("drops the films already played from what the room stores", () => {
    const { estado, vistos } = partida(3, 31);
    const completo = JSON.stringify(start(butacas(3), 31, { decks: decks() }, T0)).length;
    assert.ok(vistos.bytes <= completo + 4000, `the stored state never grows past its first size by much (${completo} → ${vistos.bytes})`);
    for (const [id, cartas] of Object.entries(estado.g.decks)) {
      const at = estado.g.cursor[id as keyof GrupoDecks] ?? 0;
      assert.ok(
        cartas!.every((carta, index) => index >= at - 1 || (carta.name === "" && carta.value === 0)),
        "a film left behind keeps only its place",
      );
    }
    assert.ok(JSON.stringify(estado).length < completo, "by the end it is smaller than it started");
    assert.deepEqual([estado.g.plays, estado.g.scores, estado.g.shown], [[], [], []], "and the night's history is not kept");
  });

  it("the public state shows only the table's films", () => {
    const pregunta = aPregunta(abre(3));
    const visto = publico(pregunta.g);
    const id = currentCategory(pregunta.g);
    assert.ok(visto.decks[id]!.length <= (pregunta.g.cursor[id] ?? 0) + 6);
    assert.equal(visto.undo, null);
    const respondida = hace(pregunta, { t: "responde", guess: verdad(pregunta) }, T0 + 500);
    const conDeshacer = publico(respondida.g);
    assert.deepEqual([conDeshacer.undo?.plays, conDeshacer.undo?.shown], [[], []]);
  });

  it("gives each person one award, with a sentence for the screen and one for their phone", () => {
    const { estado } = partida(5, 41);
    const tabla = premiosDe(estado.g);
    assert.equal(tabla.length, 5);
    for (const fila of tabla) {
      assert.ok(fila.premio.length > 0 && fila.razonEl.length > 0 && fila.razonTu.length > 0);
      assert.ok(fila.gesto === "ok" || fila.gesto === "no");
      assert.match(fila.razonTu, /\.$/);
    }
    // Nobody shares an award drawn from the night's records.
    const unicos = tabla.map((fila) => fila.premio).filter((premio) => premio !== "Buen ojo" && premio !== "Buen público" && premio !== "Primer lugar");
    assert.equal(new Set(unicos).size, unicos.length);
  });

  it("whoever wins on a «Reto» somebody lost to them still gets the winner's award", () => {
    const pregunta = aPregunta(abre(2));
    const reta = turno(pregunta);
    const retado = otro(pregunta);
    const conReto = hace(pregunta, { t: "reto", rival: retado }, T0 + 300);
    assert.equal(conReto.g.duel, retado);
    const fallo = hace(conReto, { t: "responde", guess: alReves(verdad(conReto)) }, T0 + 600);
    const tabla = premiosDe(fallo.g);
    assert.deepEqual(
      tabla.map((fila) => [fila.id, fila.lugar, fila.premio]),
      [
        [retado, 1, "Primer lugar"],
        [reta, 2, "Buen público"],
      ],
    );
    assert.equal(tabla[0]!.razonTu, "Sumaste 3 puntos.");
  });

  it("knows which films it dealt and whether they carry a partida", () => {
    const todos = decks();
    assert.equal(usadosDe(todos).length, 160);
    assert.equal(hayPartida(todos), true);
    assert.equal(hayPartida({}), false);
    assert.equal(hayPartida({ duracion: [film("a", 1)] }), false);
    assert.equal(hayPartida({ duracion: [film("a", 1), film("b", 2)] }), true);
  });

  it("is a room game: every function of the contract", () => {
    assert.deepEqual(Object.keys(mayorEnSala).sort(), ["advance", "apply", "leave", "skip", "start", "view"]);
  });
});
