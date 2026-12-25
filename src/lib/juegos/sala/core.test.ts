import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Butaca, JuegoDeSala, VistaBase } from "@/lib/juegos/sala/contrato";
import {
  alMenu,
  asientoLibre,
  avanzar,
  butacasDe,
  caduco,
  CLAVES,
  critterLibre,
  empezar,
  fotoDe,
  jugar,
  limpiaClave,
  limpiaNombre,
  listos,
  minimoDe,
  nuevaClave,
  puedeEmpezar,
  puedeEntrar,
  puedeMandar,
  quienManda,
  salir,
  SALA_MAXIMO,
  SALA_VIDA_MS,
  seguir,
  terminado,
  VISTOS_MAXIMO,
  type Asiento,
  type Juego,
  type Sala,
} from "@/lib/juegos/sala/core";

/**
 * A tiny game to exercise the room: everyone says a number before the deadline; when all have, or
 * the clock runs out, it ends. The organizer may end it early once someone has answered.
 */
type Cuenta = { seats: string[]; fuera: string[]; dichos: Record<string, number>; hasta: number; fin: boolean; seed: number; tema: string };
type Di = { di: number };

const cierra = (state: Cuenta): Cuenta => (state.fin ? state : { ...state, fin: true });
const siTodos = (state: Cuenta) => (state.seats.filter((id) => !state.fuera.includes(id)).every((id) => id in state.dichos) ? cierra(state) : state);

const cuenta: JuegoDeSala<Cuenta, Di, VistaBase & { dichos: number; mio: number | null }, { tema: string }> = {
  start: (seats: readonly Butaca[], seed, content, now) => ({ seats: seats.map((seat) => seat.id), fuera: [], dichos: {}, hasta: now + 1000, fin: false, seed, tema: content.tema }),
  apply: (state, seatId, action, now) => {
    if (state.fin || now >= state.hasta || typeof action?.di !== "number" || seatId in state.dichos) return state;
    return siTodos({ ...state, dichos: { ...state.dichos, [seatId]: action.di } });
  },
  advance: (state, now) => (!state.fin && now >= state.hasta ? cierra(state) : state),
  view: (state, viewer) => ({ dichos: Object.keys(state.dichos).length, mio: viewer.tipo === "butaca" ? (state.dichos[viewer.id] ?? null) : null, fin: state.fin, reloj: state.fin ? null : { hasta: state.hasta, total: 1000 } }),
  skip: (state) => (Object.keys(state.dichos).length > 0 ? cierra(state) : state),
  leave: (state, seatId) => (state.fuera.includes(seatId) ? state : siTodos({ ...state, fuera: [...state.fuera, seatId] })),
};

const JUEGO: Juego = { id: "cuenta", nombre: "La cuenta", linea: "", minimo: 3, maximo: 8, modulo: cuenta, contenido: async () => ({ contenido: { tema: "x" }, usados: [] }) };
const OTRO: Juego = { ...JUEGO, id: "otro", nombre: "Otro", minimo: 4, maximo: 5, modulo: { start: cuenta.start, apply: cuenta.apply, advance: cuenta.advance, view: cuenta.view } };

const T0 = 5_000_000;

const sala = (overrides: Partial<Sala> = {}): Sala => ({ id: "s1", clave: "PUMA", hostUserId: "u-host", fase: "sala", juego: null, estado: null, version: 0, jugadores: [], vistos: [], partidas: 0, expira: T0 + SALA_VIDA_MS, ...overrides });

const asiento = (seat: number, nombre: string, extra: Partial<Asiento> = {}): Asiento => ({ id: `b${seat}`, nombre, critter: seat, seat, userId: null, fuera: false, ...extra });
const TRES = [asiento(0, "Ana"), asiento(1, "Beto"), asiento(2, "Caro")];

const jugando = (asientos = TRES) => empezar(sala(), asientos, JUEGO, { contenido: { tema: "cine" }, usados: ["p1", "p2"], seed: 3 }, T0);

describe("La sala · entrar", () => {
  it("a code is a word nobody is using, and what people type is read without fuss", () => {
    assert.ok(CLAVES.length >= 100);
    assert.ok(CLAVES.every((clave) => /^[A-Z]{4}$/.test(clave)));
    assert.equal(new Set(CLAVES).size, CLAVES.length);
    assert.equal(nuevaClave(() => 0), CLAVES[0]);
    assert.equal(nuevaClave(() => 0, new Set([CLAVES[0]!])), CLAVES[1]);
    const sinPalabras = nuevaClave(() => 0.5, new Set(CLAVES));
    assert.match(sinPalabras ?? "", /^[A-Z]{4}$/);
    assert.ok(!CLAVES.includes(sinPalabras!));
    assert.equal(limpiaClave(" puma "), "PUMA");
    assert.equal(limpiaClave("pum"), null);
    assert.equal(limpiaClave("pu1a"), null);
    assert.equal(limpiaClave(null), null);
  });

  it("a name is trimmed, cut at 18 characters and never empty", () => {
    assert.equal(limpiaNombre("  Ana   María \n"), "Ana María");
    assert.equal(limpiaNombre("x".repeat(40))?.length, 18);
    assert.equal(limpiaNombre("   "), null);
    assert.equal(limpiaNombre("<b>Beto</b>"), "b Beto /b");
    assert.equal(limpiaNombre(7), null);
  });

  it("each person gets the lowest free place and a monstruito nobody has", () => {
    assert.equal(asientoLibre([]), 0);
    assert.equal(asientoLibre([asiento(0, "Ana"), asiento(2, "Caro")]), 1);
    assert.equal(asientoLibre(Array.from({ length: SALA_MAXIMO }, (_, seat) => asiento(seat, `P${seat}`))), null);
    assert.equal(critterLibre(TRES, 7, 30), 7);
    assert.equal(critterLibre(TRES, 1, 30), 3, "taken: the first free one");
    assert.equal(critterLibre(TRES, "x", 30), 3);
    assert.equal(critterLibre(TRES, 99, 30), 3);
  });

  it("says why someone cannot come in", () => {
    assert.deepEqual(puedeEntrar(sala(), TRES, { nombre: " Dani ", critter: 9 }, 30, T0), { ok: true, nombre: "Dani", seat: 3, critter: 9 });
    const error = (resultado: ReturnType<typeof puedeEntrar>) => (resultado.ok ? null : resultado.error);
    assert.equal(error(puedeEntrar(sala(), TRES, { nombre: "" }, 30, T0)), "Escribe tu nombre para entrar.");
    assert.equal(error(puedeEntrar(sala(), TRES, { nombre: "ANÁ" }, 30, T0)), "Ya hay alguien con ese nombre. Escribe otro.");
    const llena = Array.from({ length: SALA_MAXIMO }, (_, seat) => asiento(seat, `P${seat}`));
    assert.equal(error(puedeEntrar(sala(), llena, { nombre: "Dani" }, 30, T0)), "La sala está llena: caben 8.");
    assert.equal(error(puedeEntrar(sala(), TRES, { nombre: "Dani" }, 30, T0 + SALA_VIDA_MS)), "Esta sala ya cerró. Pide que abran otra.");
    // The name of someone who left is free again.
    assert.equal(puedeEntrar(sala(), [...TRES.slice(0, 2), asiento(2, "Caro", { fuera: true })], { nombre: "Caro" }, 30, T0).ok, true);
  });

  it("a room closes four hours after it opened or after its last partida started", () => {
    assert.equal(caduco(sala(), T0 + SALA_VIDA_MS - 1), false);
    assert.equal(caduco(sala(), T0 + SALA_VIDA_MS), true);
    assert.equal(jugando().expira, T0 + SALA_VIDA_MS);
    assert.equal(empezar(sala(), TRES, JUEGO, { contenido: { tema: "x" }, usados: [], seed: 1 }, T0 + 1000).expira, T0 + 1000 + SALA_VIDA_MS);
  });
});

describe("La sala · quién manda", () => {
  it("the button is on the organizer's phone when they came in with their account, on the screen otherwise", () => {
    assert.equal(quienManda(sala(), TRES), "pantalla");
    const conHost = [asiento(0, "Ana", { userId: "u-host" }), ...TRES.slice(1)];
    assert.equal(quienManda(sala(), conHost), "b0");
    assert.equal(quienManda(sala(), [asiento(0, "Ana", { userId: "u-host", fuera: true }), ...TRES.slice(1)]), "pantalla", "they left");
    assert.equal(quienManda(sala(), [asiento(0, "Ana", { userId: "u-otra" }), ...TRES.slice(1)]), "pantalla");
  });

  it("the organizer's session may always give orders; a phone only with the button", () => {
    const conHost = [asiento(0, "Ana", { userId: "u-host" }), ...TRES.slice(1)];
    assert.equal(puedeMandar(sala(), TRES, { userId: "u-host" }), true);
    assert.equal(puedeMandar(sala(), conHost, { userId: "u-host" }), true);
    assert.equal(puedeMandar(sala(), conHost, { butacaId: "b0" }), true);
    assert.equal(puedeMandar(sala(), conHost, { butacaId: "b1" }), false);
    assert.equal(puedeMandar(sala(), TRES, { butacaId: "b0" }), false);
    assert.equal(puedeMandar(sala(), TRES, { userId: "u-otra" }), false);
    assert.equal(puedeMandar(sala(), TRES, {}), false);
    assert.equal(puedeMandar(sala(), TRES, { butacaId: "pantalla" }), false, "«pantalla» is not a seat");
  });
});

describe("La sala · de la espera al juego", () => {
  it("«Ya estamos todos» waits for as many people as the room's game takes, or the game that takes the fewest", () => {
    const DOS: Juego = { ...JUEGO, id: "pareja", nombre: "De a dos", minimo: 2 };
    const par = TRES.slice(0, 2);
    assert.deepEqual([minimoDe(sala(), [JUEGO, OTRO]), minimoDe(sala(), [JUEGO, DOS]), minimoDe(sala(), [])], [3, 2, 2]);
    assert.deepEqual([minimoDe(sala({ juego: "otro" }), [JUEGO, OTRO, DOS]), minimoDe(sala({ juego: "pareja" }), [JUEGO, DOS])], [4, 2]);
    assert.equal(minimoDe(sala({ juego: "ya-no-existe" }), [JUEGO, DOS]), 2);
    assert.equal(minimoDe(sala(), [{ ...DOS, minimo: 1 }]), 2, "a room is never one person");
    // Two people: enough for the menu when one game takes two, and for a room opened for that game.
    assert.deepEqual(listos(sala(), par, [JUEGO, DOS]), { ok: true, paso: "menu" });
    assert.deepEqual(listos(sala({ juego: "pareja" }), par, [JUEGO, DOS]), { ok: true, paso: "empieza", juego: DOS });
    assert.deepEqual(listos(sala({ juego: "cuenta" }), par, [JUEGO, DOS]), { ok: false, error: "Faltan personas: se juega desde tres." });
    assert.deepEqual(listos(sala({ juego: "pareja" }), par.slice(0, 1), [DOS]), { ok: false, error: "Faltan personas: se juega desde dos." });
    assert.deepEqual(puedeEmpezar(sala(), par, DOS, T0), { ok: true });
    assert.deepEqual(puedeEmpezar(sala(), par, JUEGO, T0), { ok: false, error: "Faltan personas: La cuenta se juega desde tres." });
    assert.equal(fotoDe(sala({ juego: "pareja" }), par, [JUEGO, DOS], { pantalla: false, userId: null, butacaId: "b0" }, T0).minimo, 2);
    assert.equal(fotoDe(sala(), par, [JUEGO], { pantalla: false, userId: null, butacaId: "b0" }, T0).minimo, 3);
  });

  it("«Ya estamos todos» needs three people; it opens the menu, or the game the room was opened for", () => {
    const falta = listos(sala(), TRES.slice(0, 2), [JUEGO]);
    assert.deepEqual(falta, { ok: false, error: "Faltan personas: se juega desde tres." });
    assert.deepEqual(listos(sala(), [...TRES.slice(0, 2), asiento(2, "Caro", { fuera: true })], [JUEGO]), falta);
    assert.deepEqual(listos(sala(), TRES, [JUEGO]), { ok: true, paso: "menu" });
    assert.deepEqual(listos(sala({ juego: "cuenta" }), TRES, [JUEGO]), { ok: true, paso: "empieza", juego: JUEGO });
    assert.deepEqual(listos(sala({ juego: "ya-no-existe" }), TRES, [JUEGO]), { ok: true, paso: "menu" });
    assert.equal(listos(sala({ fase: "juego" }), TRES, [JUEGO]).ok, false);
    const menu = alMenu(sala({ juego: "cuenta", version: 4 }));
    assert.deepEqual([menu.fase, menu.juego, menu.estado, menu.version], ["menu", null, null, 5]);
  });

  it("a game starts only with as many people as it takes", () => {
    assert.deepEqual(puedeEmpezar(sala(), TRES, JUEGO, T0), { ok: true });
    assert.deepEqual(puedeEmpezar(sala(), TRES, OTRO, T0), { ok: false, error: "Faltan personas: Otro se juega desde cuatro." });
    const seis = Array.from({ length: 6 }, (_, seat) => asiento(seat, `P${seat}`));
    assert.deepEqual(puedeEmpezar(sala(), seis, OTRO, T0), { ok: false, error: "Son demasiados para Otro: caben 5." });
    assert.equal(puedeEmpezar(sala(), TRES, JUEGO, T0 + SALA_VIDA_MS).ok, false);
    assert.deepEqual(puedeEmpezar(jugando(), TRES, JUEGO, T0), { ok: false, error: "Hay una partida en curso." });
  });

  it("starting deals the game to the people present, in the order of their places, and bumps the version", () => {
    const desordenados = [asiento(2, "Caro"), asiento(0, "Ana"), asiento(3, "Dani", { fuera: true }), asiento(1, "Beto")];
    assert.deepEqual(butacasDe(desordenados).map((butaca) => butaca.nombre), ["Ana", "Beto", "Caro"]);
    const partida = empezar(sala({ version: 2, vistos: ["p0"], partidas: 1 }), desordenados, JUEGO, { contenido: { tema: "cine" }, usados: ["p1", "p2"], seed: 3 }, T0);
    assert.equal(partida.fase, "juego");
    assert.equal(partida.juego, "cuenta");
    assert.equal(partida.version, 3);
    assert.equal(partida.partidas, 2);
    assert.deepEqual(partida.jugadores, ["b0", "b1", "b2"]);
    assert.deepEqual(partida.vistos, ["p0", "p1", "p2"]);
    assert.deepEqual(partida.estado, { seats: ["b0", "b1", "b2"], fuera: [], dichos: {}, hasta: T0 + 1000, fin: false, seed: 3, tema: "cine" });
    const muchos = empezar(sala({ vistos: Array.from({ length: VISTOS_MAXIMO }, (_, index) => `v${index}`) }), TRES, JUEGO, { contenido: { tema: "x" }, usados: ["nuevo"], seed: 1 }, T0);
    assert.equal(muchos.vistos.length, VISTOS_MAXIMO);
    assert.equal(muchos.vistos.at(-1), "nuevo");
  });
});

describe("La sala · durante la partida", () => {
  it("a move that counts bumps the version; one that does not writes nothing", () => {
    const partida = jugando();
    const una = jugar(partida, JUEGO, "b0", { di: 4 }, T0 + 1);
    assert.equal(una?.version, partida.version + 1);
    assert.equal((una?.estado as Cuenta).dichos.b0, 4);
    assert.equal(jugar(una!, JUEGO, "b0", { di: 5 }, T0 + 2), null, "already answered");
    assert.equal(jugar(partida, JUEGO, "b9", { di: 1 }, T0 + 1), null, "not in the partida");
    assert.equal(jugar(partida, JUEGO, "b0", { nada: true }, T0 + 1), null);
    assert.equal(jugar(partida, OTRO, "b0", { di: 1 }, T0 + 1), null, "another game");
    assert.equal(jugar(sala(), JUEGO, "b0", { di: 1 }, T0 + 1), null, "no partida");
    assert.equal(jugar(partida, undefined, "b0", { di: 1 }, T0 + 1), null);
  });

  it("whoever came in after the start waits for the next partida", () => {
    const partida = jugando();
    assert.equal(jugar(partida, JUEGO, "b3", { di: 1 }, T0 + 1), null);
    assert.deepEqual(partida.jugadores, ["b0", "b1", "b2"]);
  });

  it("the clock moves the game for whoever asks first, and only once", () => {
    const partida = jugando();
    assert.equal(avanzar(partida, JUEGO, T0 + 999), null);
    const cerrada = avanzar(partida, JUEGO, T0 + 1000);
    assert.equal(cerrada?.version, partida.version + 1);
    assert.equal(terminado(cerrada!, JUEGO), true);
    assert.equal(avanzar(cerrada!, JUEGO, T0 + 1000), null, "the second poll writes nothing");
    assert.equal(avanzar(cerrada!, JUEGO, T0 + 9999), null);
  });

  it("an answer that arrives after the deadline is late: the clock counts first", () => {
    const partida = jugando();
    const tarde = jugar(partida, JUEGO, "b0", { di: 4 }, T0 + 1500);
    assert.equal(tarde?.version, partida.version + 1);
    assert.deepEqual((tarde?.estado as Cuenta).dichos, {});
    assert.equal((tarde?.estado as Cuenta).fin, true);
  });

  it("the advance button works where the game lets it, and a game without one ignores it", () => {
    const partida = jugando();
    assert.equal(seguir(partida, JUEGO, T0 + 1), null, "nobody answered yet");
    const una = jugar(partida, JUEGO, "b0", { di: 4 }, T0 + 1)!;
    const cerrada = seguir(una, JUEGO, T0 + 2);
    assert.equal(terminado(cerrada!, JUEGO), true);
    assert.equal(cerrada?.version, una.version + 1);
    assert.equal(seguir({ ...una, juego: "otro" }, OTRO, T0 + 2), null);
  });

  it("when someone leaves, the game stops waiting for them", () => {
    const partida = jugando();
    const dos = jugar(jugar(partida, JUEGO, "b0", { di: 1 }, T0 + 1)!, JUEGO, "b1", { di: 2 }, T0 + 2)!;
    assert.equal(terminado(dos, JUEGO), false);
    const sinCaro = salir(dos, JUEGO, "b2", T0 + 3);
    assert.equal(terminado(sinCaro!, JUEGO), true);
    assert.equal(salir(sinCaro!, JUEGO, "b2", T0 + 4), null);
    assert.equal(salir(dos, JUEGO, "b9", T0 + 3), null);
    assert.equal(salir({ ...dos, juego: "otro" }, OTRO, "b2", T0 + 3), null, "a game without leave");
  });

  it("another partida can start only once this one is over", () => {
    const partida = jugando();
    assert.equal(puedeEmpezar(partida, TRES, JUEGO, T0 + 1).ok, false);
    const cerrada = avanzar(partida, JUEGO, T0 + 1000)!;
    assert.deepEqual(puedeEmpezar(cerrada, TRES, JUEGO, T0 + 1001), { ok: true });
    const otra = empezar(cerrada, [...TRES, asiento(3, "Dani")], JUEGO, { contenido: { tema: "y" }, usados: ["p3"], seed: 9 }, T0 + 2000);
    assert.equal(otra.partidas, 2);
    assert.deepEqual(otra.jugadores, ["b0", "b1", "b2", "b3"], "whoever was waiting is in now");
    assert.deepEqual(otra.vistos, ["p1", "p2", "p3"]);
    assert.equal(terminado(otra, JUEGO), false);
  });
});
