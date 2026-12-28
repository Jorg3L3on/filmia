import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq } from "drizzle-orm";
import { db, juegoSalaButacas, juegoSalas } from "@/db";
import type { Butaca, JuegoDeSala, VistaBase } from "@/lib/juegos/sala/contrato";
import { SALA_VIDA_MS, type Foto, type Juego } from "@/lib/juegos/sala/core";
import { creaSalas } from "@/lib/juegos/sala/store";
import { seeder } from "@/lib/test-support/seed";

/**
 * The room against a real (local) Postgres: what the pure tests cannot show. Two phones writing at
 * the same moment, a deadline that several screens notice at once, and who may give orders.
 *
 * The game is a tiny one: everyone says a number before the deadline; it ends when all have or
 * when the clock runs out.
 */
type Cuenta = { seats: string[]; fuera: string[]; dichos: Record<string, number>; hasta: number; fin: boolean; tema: string };
type Vista = VistaBase & { dichos: number; mio: number | null };

const cierra = (state: Cuenta): Cuenta => (state.fin ? state : { ...state, fin: true });
const siTodos = (state: Cuenta) => (state.seats.filter((id) => !state.fuera.includes(id)).every((id) => id in state.dichos) ? cierra(state) : state);

const cuenta: JuegoDeSala<Cuenta, { di?: unknown }, Vista, { tema: string }> = {
  start: (seats: readonly Butaca[], _seed, content, now) => ({ seats: seats.map((seat) => seat.id), fuera: [], dichos: {}, hasta: now + 1000, fin: false, tema: content.tema }),
  apply: (state, seatId, action, now) => {
    if (state.fin || now >= state.hasta || typeof action?.di !== "number" || seatId in state.dichos) return state;
    return siTodos({ ...state, dichos: { ...state.dichos, [seatId]: action.di } });
  },
  advance: (state, now) => (!state.fin && now >= state.hasta ? cierra(state) : state),
  view: (state, viewer) => ({ dichos: Object.keys(state.dichos).length, mio: viewer.tipo === "butaca" ? (state.dichos[viewer.id] ?? null) : null, fin: state.fin, reloj: state.fin ? null : { hasta: state.hasta, total: 1000 } }),
  skip: (state) => (Object.keys(state.dichos).length > 0 ? cierra(state) : state),
  leave: (state, seatId) => (state.fuera.includes(seatId) ? state : siTodos({ ...state, fuera: [...state.fuera, seatId] })),
};

let repartos = 0;
const JUEGO: Juego = {
  id: "cuenta",
  nombre: "La cuenta",
  linea: "Digan un número.",
  minimo: 3,
  maximo: 8,
  modulo: cuenta,
  contenido: async () => {
    repartos += 1;
    return { contenido: { tema: "x" }, usados: [`tema-${repartos}`] };
  },
};

const salas = creaSalas([JUEGO]);
const T0 = Date.now();

const vistaDe = (foto: Foto) => foto.vista as Vista;

describeWithDb("the game room in the database (FIL-107)", () => {
  const seed = seeder("sala-juegos");
  let host = "";
  let otro = "";

  before(async () => {
    host = await seed.user("Host");
    otro = await seed.user("Otro");
  });

  after(async () => {
    await seed.cleanup();
  });

  const abre = async (juego: string | null = "cuenta", now = T0) => {
    const clave = await salas.abre(host, juego, now);
    assert.ok(clave, "a room opens");
    return clave;
  };

  const entra = async (clave: string, nombre: string, userId: string | null = null, now = T0) => {
    const entrada = await salas.entra(clave, { nombre }, userId, now);
    assert.ok(entrada.ok, entrada.ok ? "" : entrada.error);
    return { token: entrada.token, id: entrada.foto.yo! };
  };

  const pantalla = { pantalla: true, userId: "" };
  const foto = async (clave: string, mirador: Parameters<typeof salas.foto>[1], now = T0) => {
    const respuesta = await salas.foto(clave, mirador.pantalla ? { ...mirador, userId: mirador.userId || host } : mirador, now);
    assert.ok(respuesta.ok, respuesta.ok ? "" : respuesta.error);
    return respuesta.foto;
  };

  it("opens a room with a code; opening another closes the one before", async () => {
    const primera = await abre();
    assert.match(primera, /^[A-Z]{4}$/);
    const segunda = await abre();
    assert.equal((await salas.foto(primera, pantalla, T0)).ok, false, "the first room is gone");
    assert.equal((await foto(segunda, pantalla)).fase, "sala");
  });

  it("gives each person a seat, a monstruito and a token; the token is what says who they are", async () => {
    const clave = await abre();
    const ana = await entra(clave, "Ana");
    const beto = await entra(clave, "Beto");
    const sala = await foto(clave, pantalla);
    assert.deepEqual(sala.butacas.map(({ nombre, seat, critter }) => [nombre, seat, critter]), [["Ana", 0, 0], ["Beto", 1, 1]]);
    assert.equal(sala.yo, "pantalla");
    assert.equal((await foto(clave, { token: ana.token })).yo, ana.id);
    assert.equal((await foto(clave, { token: beto.token })).yo, beto.id);
    assert.equal((await foto(clave, { token: "x".repeat(32) })).yo, null, "an invented token is nobody");
    assert.equal((await foto(clave, {})).yo, null);
    const rows = await db.select().from(juegoSalaButacas).where(eq(juegoSalaButacas.id, ana.id));
    assert.notEqual(rows[0]!.tokenHash, ana.token, "the table keeps the hash, not the token");

    const repetido = await salas.entra(clave, { nombre: " ana " }, null, T0);
    assert.deepEqual(repetido, { ok: false, error: "Ya hay alguien con ese nombre. Escribe otro." });
    assert.equal((await salas.entra("ZZZZ", { nombre: "Ana" }, null, T0)).ok, false);
  });

  it("someone who is not the organizer does not get the shared screen", async () => {
    const clave = await abre();
    const ajena = await salas.foto(clave, { pantalla: true, userId: otro }, T0);
    assert.ok(ajena.ok);
    assert.equal(ajena.foto.yo, null);
    assert.equal(ajena.foto.mando, false);
    assert.deepEqual(await salas.manda(clave, { pantalla: true, userId: otro }, { t: "listos" }, T0), { ok: false, error: "Solo quien abrió la sala puede hacer eso." });
  });

  const OCHO = ["Ana", "Beto", "Caro", "Dani", "Eli", "Fer", "Gil", "Hugo"];

  it("seats eight people who come in at the same moment, each in their own place", async () => {
    const clave = await abre();
    const entradas = await Promise.all(OCHO.map((nombre) => salas.entra(clave, { nombre }, null, T0)));
    assert.deepEqual(entradas.map((entrada) => (entrada.ok ? "ok" : entrada.error)), OCHO.map(() => "ok"));
    const sala = await foto(clave, pantalla);
    assert.deepEqual(sala.butacas.map((butaca) => butaca.seat), [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(sala.butacas.map((butaca) => butaca.nombre).sort(), OCHO);
  });

  it("nine at the same moment: eight come in and the ninth hears the room is full", async () => {
    const clave = await abre();
    const entradas = await Promise.all([...OCHO, "Ines"].map((nombre) => salas.entra(clave, { nombre }, null, T0)));
    assert.deepEqual(entradas.flatMap((entrada) => (entrada.ok ? [] : [entrada.error])), ["La sala está llena: caben 8."]);
    assert.equal((await foto(clave, pantalla)).butacas.length, 8);
  });

  it("is full at eight", async () => {
    const clave = await abre();
    for (const nombre of ["A", "B", "C", "D", "E", "F", "G", "H"]) await entra(clave, nombre);
    assert.deepEqual(await salas.entra(clave, { nombre: "Nueve" }, null, T0), { ok: false, error: "La sala está llena: caben 8." });
  });

  it("starts only from three, and only when the organizer says so", async () => {
    const clave = await abre();
    const ana = await entra(clave, "Ana");
    await entra(clave, "Beto");
    assert.deepEqual(await salas.manda(clave, pantalla.pantalla ? { pantalla: true, userId: host } : {}, { t: "listos" }, T0), { ok: false, error: "Faltan personas: se juega desde tres." });
    await entra(clave, "Caro");
    assert.deepEqual(await salas.manda(clave, { token: ana.token }, { t: "listos" }, T0), { ok: false, error: "Solo quien abrió la sala puede hacer eso." });
    const empezo = await salas.manda(clave, { pantalla: true, userId: host }, { t: "listos" }, T0);
    assert.ok(empezo.ok);
    assert.equal(empezo.foto.fase, "juego");
    assert.equal(empezo.foto.jugadores.length, 3);
    assert.deepEqual(vistaDe(empezo.foto).reloj, { hasta: T0 + 1000, total: 1000 });
  });

  it("puts the advance button on the organizer's own phone when they come in signed in", async () => {
    const clave = await abre();
    const ana = await entra(clave, "Ana");
    await entra(clave, "Beto");
    const jefa = await entra(clave, "Jefa", host);
    assert.equal((await foto(clave, { token: ana.token })).manda, jefa.id);
    assert.equal((await foto(clave, { token: ana.token })).mando, false);
    assert.equal((await foto(clave, { token: jefa.token })).mando, true);
    const empezo = await salas.manda(clave, { token: jefa.token }, { t: "listos" }, T0);
    assert.ok(empezo.ok);
    assert.equal(empezo.foto.fase, "juego");
  });

  it("keeps both answers when two phones answer at the same moment", async () => {
    const clave = await abre();
    const gente = [await entra(clave, "Ana"), await entra(clave, "Beto"), await entra(clave, "Caro")];
    await salas.manda(clave, { pantalla: true, userId: host }, { t: "listos" }, T0);
    const antes = await foto(clave, pantalla, T0 + 1);
    const respuestas = await Promise.all(gente.map((cada, index) => salas.juega(clave, cada.token, { di: index + 1 }, T0 + 10)));
    assert.ok(respuestas.every((respuesta) => respuesta.ok));
    const despues = await foto(clave, pantalla, T0 + 20);
    assert.equal(vistaDe(despues).dichos, 3, "no answer was lost to another one's write");
    assert.equal(vistaDe(despues).fin, true);
    assert.equal(despues.version, antes.version + 3);
    assert.equal(vistaDe(await foto(clave, { token: gente[1]!.token }, T0 + 20)).mio, 2, "each phone sees its own answer only");
  });

  const partidaDeOcho = async () => {
    const clave = await abre();
    const gente = [];
    for (const nombre of OCHO) gente.push(await entra(clave, nombre));
    assert.ok((await salas.manda(clave, { pantalla: true, userId: host }, { t: "listos" }, T0)).ok);
    return { clave, gente };
  };

  it("keeps the eight answers when eight phones answer at the same moment", async () => {
    const { clave, gente } = await partidaDeOcho();
    const respuestas = await Promise.all(gente.map((cada, index) => salas.juega(clave, cada.token, { di: index + 1 }, T0 + 10)));
    assert.deepEqual(respuestas.map((respuesta) => (respuesta.ok ? vistaDe(respuesta.foto).mio : respuesta.error)), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.equal(vistaDe(await foto(clave, pantalla, T0 + 11)).dichos, 8);
  });

  it("says so when an answer could not be saved: nobody hears ok and loses it", async () => {
    const { clave, gente } = await partidaDeOcho();
    // One try each: of eight at the same moment some lose, and every one of those must be told.
    const respuestas = await Promise.all(gente.map((cada, index) => creaSalas([JUEGO], { intentos: 1 }).juega(clave, cada.token, { di: index + 1 }, T0 + 10)));
    const guardadas = respuestas.filter((respuesta) => respuesta.ok).length;
    assert.equal(vistaDe(await foto(clave, pantalla, T0 + 11)).dichos, guardadas);
    for (const respuesta of respuestas) assert.ok(respuesta.ok || respuesta.error === "No se pudo. Intenta de nuevo.");
  });

  it("a room too busy to write refuses the move, changes nothing and still shows itself", async () => {
    const { clave, gente } = await partidaDeOcho();
    const ocupada = creaSalas([JUEGO], { intentos: 0 });
    const no = { ok: false, error: "No se pudo. Intenta de nuevo." };
    const host8 = { pantalla: true, userId: host };
    const antes = await foto(clave, pantalla, T0 + 5);
    assert.deepEqual(await ocupada.juega(clave, gente[0]!.token, { di: 1 }, T0 + 10), no);
    assert.deepEqual(await ocupada.manda(clave, host8, { t: "sigue", version: antes.version }, T0 + 10), no);
    assert.deepEqual(await ocupada.manda(clave, host8, { t: "saca", butaca: gente[0]!.id }, T0 + 10), no);
    assert.deepEqual(await ocupada.sale(clave, gente[1]!.token, T0 + 10), no);
    const vista = await ocupada.foto(clave, host8, T0 + 10);
    assert.ok(vista.ok, "a screen that asks never loses the room over someone else's write");
    assert.equal(vista.foto.version, antes.version);
    assert.ok(vista.foto.butacas.every((butaca) => !butaca.fuera), "whoever could not be taken out is still in, to try again");
  });

  it("refuses an answer without a seat, and one from someone who came in after the start", async () => {
    const clave = await abre();
    for (const nombre of ["Ana", "Beto", "Caro"]) await entra(clave, nombre);
    await salas.manda(clave, { pantalla: true, userId: host }, { t: "listos" }, T0);
    assert.deepEqual(await salas.juega(clave, "x".repeat(32), { di: 1 }, T0 + 10), { ok: false, error: "Ya no estás en esta sala. Vuelve a entrar con la clave." });
    const tarde = await entra(clave, "Tarde", null, T0 + 10);
    const respuesta = await salas.juega(clave, tarde.token, { di: 9 }, T0 + 20);
    assert.ok(respuesta.ok);
    assert.equal(respuesta.foto.jugadores.includes(tarde.id), false);
    assert.equal(vistaDe(await foto(clave, pantalla, T0 + 30)).dichos, 0, "they wait for the next partida");
  });

  it("moves on once when several screens notice the deadline together", async () => {
    const clave = await abre();
    const gente = [await entra(clave, "Ana"), await entra(clave, "Beto"), await entra(clave, "Caro")];
    await salas.manda(clave, { pantalla: true, userId: host }, { t: "listos" }, T0);
    const antes = await foto(clave, pantalla, T0 + 500);
    assert.equal(vistaDe(antes).fin, false);
    const fotos = await Promise.all([...gente.map((cada) => salas.foto(clave, { token: cada.token }, T0 + 1500)), salas.foto(clave, { pantalla: true, userId: host }, T0 + 1500)]);
    for (const respuesta of fotos) {
      assert.ok(respuesta.ok);
      assert.equal(vistaDe(respuesta.foto).fin, true);
      assert.equal(respuesta.foto.version, antes.version + 1, "one write, whoever made it");
    }
    const tarde = await salas.juega(clave, gente[0]!.token, { di: 5 }, T0 + 1600);
    assert.ok(tarde.ok);
    assert.equal(vistaDe(tarde.foto).mio, null, "an answer after the deadline does not count");
  });

  it("the advance button moves one step, even on a double tap", async () => {
    const clave = await abre();
    const gente = [await entra(clave, "Ana"), await entra(clave, "Beto"), await entra(clave, "Caro")];
    await salas.manda(clave, { pantalla: true, userId: host }, { t: "listos" }, T0);
    const nada = await salas.manda(clave, { pantalla: true, userId: host }, { t: "sigue", version: (await foto(clave, pantalla, T0 + 1)).version }, T0 + 2);
    assert.ok(nada.ok);
    assert.equal(vistaDe(nada.foto).fin, false, "nothing to skip while nobody has answered");
    await salas.juega(clave, gente[0]!.token, { di: 1 }, T0 + 10);
    const vista = await foto(clave, pantalla, T0 + 11);
    const [uno, dos] = await Promise.all([
      salas.manda(clave, { pantalla: true, userId: host }, { t: "sigue", version: vista.version }, T0 + 12),
      salas.manda(clave, { pantalla: true, userId: host }, { t: "sigue", version: vista.version }, T0 + 12),
    ]);
    assert.ok(uno.ok && dos.ok);
    assert.equal((await foto(clave, pantalla, T0 + 13)).version, vista.version + 1);
  });

  it("stops waiting for someone who leaves in the middle, and keeps them on the board until the next partida", async () => {
    const clave = await abre();
    const [ana, beto, caro] = [await entra(clave, "Ana"), await entra(clave, "Beto"), await entra(clave, "Caro")];
    await salas.manda(clave, { pantalla: true, userId: host }, { t: "listos" }, T0);
    await salas.juega(clave, ana.token, { di: 1 }, T0 + 10);
    await salas.juega(clave, beto.token, { di: 2 }, T0 + 20);
    assert.deepEqual(await salas.sale(clave, caro.token, T0 + 30), { ok: true });
    const sala = await foto(clave, pantalla, T0 + 40);
    assert.equal(vistaDe(sala).fin, true, "the two who are left had answered");
    assert.equal(sala.butacas.find((butaca) => butaca.id === caro.id)?.fuera, true);
    assert.equal((await foto(clave, { token: caro.token }, T0 + 40)).yo, null, "their token no longer opens the seat");

    const sinGente = await salas.manda(clave, { pantalla: true, userId: host }, { t: "otra" }, T0 + 50);
    assert.deepEqual(sinGente, { ok: false, error: "Faltan personas: La cuenta se juega desde tres." });
    await entra(clave, "Dani", null, T0 + 60);
    const otra = await salas.manda(clave, { pantalla: true, userId: host }, { t: "otra" }, T0 + 70);
    assert.ok(otra.ok);
    assert.deepEqual(otra.foto.butacas.map((butaca) => butaca.nombre), ["Ana", "Beto", "Dani"]);
    assert.equal(vistaDe(otra.foto).fin, false);
  });

  it("frees the place of someone who leaves before the game starts, and lets the organizer take someone out", async () => {
    const clave = await abre();
    const ana = await entra(clave, "Ana");
    const beto = await entra(clave, "Beto");
    await salas.sale(clave, ana.token, T0);
    assert.deepEqual((await foto(clave, pantalla)).butacas.map((butaca) => butaca.nombre), ["Beto"]);
    const otraAna = await entra(clave, "Ana");
    assert.equal((await foto(clave, { token: otraAna.token })).butacas.find((butaca) => butaca.id === otraAna.id)?.seat, 0);
    const saca = await salas.manda(clave, { pantalla: true, userId: host }, { t: "saca", butaca: beto.id }, T0);
    assert.ok(saca.ok);
    assert.deepEqual(saca.foto.butacas.map((butaca) => butaca.nombre), ["Ana"]);
  });

  it("goes through the menu when the room was opened without a game, and back to it to change games", async () => {
    const clave = await abre(null);
    for (const nombre of ["Ana", "Beto", "Caro"]) await entra(clave, nombre);
    const menu = await salas.manda(clave, { pantalla: true, userId: host }, { t: "listos" }, T0);
    assert.ok(menu.ok);
    assert.equal(menu.foto.fase, "menu");
    assert.deepEqual(menu.foto.juegos.map((juego) => juego.id), ["cuenta"]);
    assert.equal((await salas.manda(clave, { pantalla: true, userId: host }, { t: "juego", id: "no-hay" }, T0)).ok, false);
    const juego = await salas.manda(clave, { pantalla: true, userId: host }, { t: "juego", id: "cuenta" }, T0);
    assert.ok(juego.ok);
    assert.equal(juego.foto.fase, "juego");
    assert.deepEqual(await salas.manda(clave, { pantalla: true, userId: host }, { t: "menu" }, T0 + 10), { ok: false, error: "La partida no ha terminado." });
    assert.deepEqual(await salas.manda(clave, { pantalla: true, userId: host }, { t: "juego", id: "cuenta" }, T0 + 10), { ok: false, error: "Hay una partida en curso." });
    const fin = await foto(clave, pantalla, T0 + 2000);
    assert.equal(vistaDe(fin).fin, true);
    const vuelta = await salas.manda(clave, { pantalla: true, userId: host }, { t: "menu" }, T0 + 2100);
    assert.ok(vuelta.ok);
    assert.equal(vuelta.foto.fase, "menu");
    assert.equal(vuelta.foto.vista, null);
  });

  it("remembers what a room already used, so another partida is dealt other content", async () => {
    const clave = await abre();
    for (const nombre of ["Ana", "Beto", "Caro"]) await entra(clave, nombre);
    await salas.manda(clave, { pantalla: true, userId: host }, { t: "listos" }, T0);
    await foto(clave, pantalla, T0 + 2000);
    await salas.manda(clave, { pantalla: true, userId: host }, { t: "otra" }, T0 + 2100);
    const [row] = await db.select().from(juegoSalas).where(eq(juegoSalas.clave, clave));
    assert.equal((row!.vistos as string[]).length, 2);
    assert.equal(row!.partidas, 2);
  });

  it("closes a room four hours after its last partida started", async () => {
    const clave = await abre();
    assert.equal(await salas.mia(host, T0), clave, "the organizer can find their open room again");
    assert.equal(await salas.mia(otro, T0), null);
    const [vieja] = await db.select({ id: juegoSalas.id }).from(juegoSalas).where(eq(juegoSalas.clave, clave));
    const ana = await entra(clave, "Ana");
    const tarde = T0 + SALA_VIDA_MS + 1;
    assert.equal(await salas.mia(host, tarde), null);
    assert.deepEqual(await salas.foto(clave, { token: ana.token }, tarde), { ok: false, error: "Esta sala ya cerró. Pide que abran otra." });
    assert.deepEqual(await salas.entra(clave, { nombre: "Beto" }, null, tarde), { ok: false, error: "Esta sala ya cerró. Pide que abran otra." });
    await salas.abre(otro, "cuenta", tarde);
    // By id: the new room may get the same word.
    assert.equal((await db.select().from(juegoSalas).where(eq(juegoSalas.id, vieja!.id))).length, 0, "opening a room sweeps the ones past their time");
  });
});
