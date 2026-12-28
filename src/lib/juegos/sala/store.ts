import { createHash, randomBytes } from "node:crypto";
import { createId } from "@paralleldrive/cuid2";
import { and, eq, gt, inArray, isNotNull, lt, or } from "drizzle-orm";
import { db, juegoSalaButacas, juegoSalas, type JuegoSalaButacaRow, type JuegoSalaRow } from "@/db";
import {
  SALA_CRITTERS,
  SALA_MAXIMO,
  SALA_VIDA_MS,
  alMenu,
  avanzar,
  caduco,
  empezar,
  esOrden,
  fotoDe,
  jugar,
  limpiaClave,
  listos,
  nuevaClave,
  puedeEmpezar,
  puedeEntrar,
  puedeMandar,
  salir,
  seguir,
  terminado,
  type Asiento,
  type Fase,
  type Foto,
  type Juego,
  type Sala,
} from "@/lib/juegos/sala/core";

/**
 * The game room in the database (FIL-107). One row holds the room and the state of the game being
 * played; every write goes `UPDATE … WHERE version = the one I read`, so of two phones writing at
 * the same moment one wins and the other reads again and retries. Nothing here trusts a phone: a
 * seat is whoever holds its token, and the table only keeps the token's sha256.
 */

export type Respuesta = { ok: true; foto: Foto } | { ok: false; error: string };

const NO_EXISTE = "No encontramos esa sala. Revisa la clave.";
const CERRO = "Esta sala ya cerró. Pide que abran otra.";
const SIN_LUGAR = "Ya no estás en esta sala. Vuelve a entrar con la clave.";
const OTRA_VEZ = "No se pudo. Intenta de nuevo.";

/**
 * How many times a write is tried when others write the same room at the same moment. Each round
 * lets at least one through, so a full room needs one per seat; the rest is for the clock and for
 * people who come and go meanwhile.
 */
const INTENTOS = SALA_MAXIMO * 3;

/** A short wait, never the same for two phones, so the ones that collided do not collide again. */
const respira = (intento: number) => new Promise<void>((sigue) => setTimeout(sigue, Math.random() * 20 * Math.min(intento + 1, 4)));

export const hashButaca = (token: string) => createHash("sha256").update(token).digest("hex");
const TOKEN = /^[A-Za-z0-9_-]{32}$/;

type Lectura = { sala: Sala; asientos: Asiento[]; llaves: Map<string, string> };

const esFase = (fase: string): fase is Fase => fase === "sala" || fase === "menu" || fase === "juego";
const textos = (value: unknown) => (Array.isArray(value) ? value.filter((cada): cada is string => typeof cada === "string") : []);

const salaDe = (row: JuegoSalaRow): Sala => ({
  id: row.id,
  clave: row.clave,
  hostUserId: row.hostUserId,
  fase: esFase(row.fase) ? row.fase : "sala",
  juego: row.juego,
  estado: row.estado ?? null,
  version: row.version,
  jugadores: textos(row.jugadores),
  vistos: textos(row.vistos),
  partidas: row.partidas,
  expira: row.expiresAt.getTime(),
});

const asientoDe = (row: JuegoSalaButacaRow): Asiento => ({ id: row.id, nombre: row.nombre, critter: row.critter, seat: row.seat, userId: row.userId, fuera: row.leftAt != null });

/** The room and its seats, in one round trip. */
const lee = async (clave: string): Promise<Lectura | null> => {
  const [salas, butacas] = await db.batch([
    db.select().from(juegoSalas).where(eq(juegoSalas.clave, clave)).limit(1),
    db
      .select()
      .from(juegoSalaButacas)
      .where(inArray(juegoSalaButacas.salaId, db.select({ id: juegoSalas.id }).from(juegoSalas).where(eq(juegoSalas.clave, clave))))
      .orderBy(juegoSalaButacas.seat),
  ]);
  const row = salas[0];
  if (!row) return null;
  return { sala: salaDe(row), asientos: butacas.map(asientoDe), llaves: new Map(butacas.map((butaca) => [butaca.tokenHash, butaca.id])) };
};

/** Writes the room only if nobody wrote since it was read. */
const guarda = async (antes: Sala, despues: Sala) => {
  const filas = await db
    .update(juegoSalas)
    .set({
      fase: despues.fase,
      juego: despues.juego,
      estado: despues.estado ?? null,
      jugadores: despues.jugadores,
      vistos: despues.vistos,
      partidas: despues.partidas,
      version: despues.version,
      expiresAt: new Date(despues.expira),
    })
    .where(and(eq(juegoSalas.id, antes.id), eq(juegoSalas.version, antes.version)))
    .returning({ id: juegoSalas.id });
  return filas.length === 1;
};

const butacaDe = (lectura: Lectura, token: unknown) => {
  if (typeof token !== "string" || !TOKEN.test(token)) return null;
  const id = lectura.llaves.get(hashButaca(token));
  return lectura.asientos.find((asiento) => asiento.id === id && !asiento.fuera) ?? null;
};

/** The people who left a partida keep their row while its scoreboard is up; then they go. */
const limpiaFuera = (salaId: string) => db.delete(juegoSalaButacas).where(and(eq(juegoSalaButacas.salaId, salaId), isNotNull(juegoSalaButacas.leftAt)));

export type Mirador = { pantalla?: boolean; userId?: string | null; token?: unknown };

export type Entrada = { ok: true; token: string; foto: Foto } | { ok: false; error: string };

type Movida = { ok: true; lectura: Lectura } | { ok: false; error: string };

/**
 * The rooms of a set of games. The app's own are in `salas.ts`; tests make theirs with a game
 * that needs no content file, and with fewer tries to see a room that is too busy.
 */
export const creaSalas = (juegos: readonly Juego[], { intentos = INTENTOS }: { intentos?: number } = {}) => {
  const juegoDeSala = (id: string | null | undefined) => juegos.find((juego) => juego.id === id);

  /**
   * Read, decide, write; again when someone else wrote in between. `paso` returns the room as it
   * should be, or null when there is nothing to write. When every try lost, nothing was written and
   * the answer is an error: whoever made the move must hear it, never an ok (FIL-133).
   */
  const mueve = async (clave: string, paso: (lectura: Lectura) => Sala | null): Promise<Movida> => {
    for (let intento = 0; intento < intentos; intento += 1) {
      const lectura = await lee(clave);
      if (!lectura) return { ok: false, error: NO_EXISTE };
      const despues = paso(lectura);
      if (!despues) return { ok: true, lectura };
      if (await guarda(lectura.sala, despues)) return { ok: true, lectura: { ...lectura, sala: despues } };
      await respira(intento);
    }
    return { ok: false, error: OTRA_VEZ };
  };

  /**
   * A new room for `hostUserId`. One room for each organizer: opening another closes the one before,
   * which also frees its code. Rooms past their time are swept here, so no cron is needed.
   */
  const abreSala = async (hostUserId: string, juegoId: string | null, now = Date.now()): Promise<string | null> => {
    await db.delete(juegoSalas).where(or(lt(juegoSalas.expiresAt, new Date(now)), eq(juegoSalas.hostUserId, hostUserId)));
    const juego = juegoDeSala(juegoId)?.id ?? null;
    for (let intento = 0; intento < INTENTOS; intento += 1) {
      const ocupadas = new Set((await db.select({ clave: juegoSalas.clave }).from(juegoSalas)).map((fila) => fila.clave));
      const clave = nuevaClave(Math.random, ocupadas);
      if (!clave) return null;
      const filas = await db
        .insert(juegoSalas)
        .values({ id: createId(), clave, hostUserId, juego, fase: "sala", expiresAt: new Date(now + SALA_VIDA_MS), createdAt: new Date(now) })
        .onConflictDoNothing()
        .returning({ id: juegoSalas.id });
      if (filas.length === 1) return clave;
    }
    return null;
  };

  /** The code of the room this person has open, to go back to it; null when there is none. */
  const salaDe = async (hostUserId: string, now = Date.now()): Promise<string | null> => {
    const [fila] = await db
      .select({ clave: juegoSalas.clave })
      .from(juegoSalas)
      .where(and(eq(juegoSalas.hostUserId, hostUserId), gt(juegoSalas.expiresAt, new Date(now))))
      .limit(1);
    return fila?.clave ?? null;
  };

  const fotoPara = (lectura: Lectura, mirador: Mirador, now: number): Foto =>
    fotoDe(lectura.sala, lectura.asientos, juegos, { pantalla: mirador.pantalla === true, userId: mirador.userId ?? null, butacaId: butacaDe(lectura, mirador.token)?.id ?? null }, now);

  /**
   * What a screen sees right now. Whoever asks after a deadline moves the game on: the write is
   * guarded by the version, so of everyone asking at that moment only one advances it.
   */
  const fotoDeSala = async (claveCruda: unknown, mirador: Mirador, now = Date.now()): Promise<Respuesta> => {
    const clave = limpiaClave(claveCruda);
    if (!clave) return { ok: false, error: NO_EXISTE };
    const movida = await mueve(clave, ({ sala }) => avanzar(sala, juegoDeSala(sala.juego), now));
    // Someone else moved it: this screen only looks, so it gets the room as it is now.
    const lectura = movida.ok ? movida.lectura : await lee(clave);
    if (!lectura) return { ok: false, error: NO_EXISTE };
    if (caduco(lectura.sala, now)) return { ok: false, error: CERRO };
    return { ok: true, foto: fotoPara(lectura, mirador, now) };
  };

  /** A person comes in: a seat, a monstruito and the token their phone keeps. */
  const entraASala = async (claveCruda: unknown, input: { nombre: unknown; critter?: unknown }, userId: string | null, now = Date.now()): Promise<Entrada> => {
    const clave = limpiaClave(claveCruda);
    if (!clave) return { ok: false, error: NO_EXISTE };
    for (let intento = 0; intento < intentos; intento += 1) {
      const lectura = await lee(clave);
      if (!lectura) return { ok: false, error: NO_EXISTE };
      const lugar = puedeEntrar(lectura.sala, lectura.asientos, input, SALA_CRITTERS, now);
      if (!lugar.ok) return lugar;
      const token = randomBytes(24).toString("base64url");
      // Two people at the same moment want the same place: the unique index lets one in, the other tries the next.
      const filas = await db
        .insert(juegoSalaButacas)
        .values({ id: createId(), salaId: lectura.sala.id, tokenHash: hashButaca(token), nombre: lugar.nombre, critter: lugar.critter, seat: lugar.seat, userId, joinedAt: new Date(now) })
        .onConflictDoNothing()
        .returning({ id: juegoSalaButacas.id });
      if (filas.length !== 1) {
        await respira(intento);
        continue;
      }
      const despues = await lee(clave);
      if (!despues) return { ok: false, error: NO_EXISTE };
      return { ok: true, token, foto: fotoPara(despues, { token, userId }, now) };
    }
    return { ok: false, error: OTRA_VEZ };
  };

  /**
   * A seat goes: in the middle of a partida its points stay on the board, otherwise the place is free
   * again. The game hears it first: if that could not be written, the seat stays and can be tried again.
   */
  const quita = async (lectura: Lectura, asiento: Asiento, now: number): Promise<{ ok: true } | { ok: false; error: string }> => {
    const juego = juegoDeSala(lectura.sala.juego);
    const enPartida = lectura.sala.fase === "juego" && lectura.sala.jugadores.includes(asiento.id);
    if (!enPartida) {
      await db.delete(juegoSalaButacas).where(eq(juegoSalaButacas.id, asiento.id));
      return { ok: true };
    }
    const movida = await mueve(lectura.sala.clave, ({ sala }) => salir(sala, juego, asiento.id, now));
    if (!movida.ok) return movida;
    await db.update(juegoSalaButacas).set({ leftAt: new Date(now) }).where(eq(juegoSalaButacas.id, asiento.id));
    return { ok: true };
  };

  const saleDeSala = async (claveCruda: unknown, token: unknown, now = Date.now()): Promise<{ ok: true } | { ok: false; error: string }> => {
    const clave = limpiaClave(claveCruda);
    const lectura = clave ? await lee(clave) : null;
    if (!lectura) return { ok: false, error: NO_EXISTE };
    const asiento = butacaDe(lectura, token);
    return asiento ? quita(lectura, asiento, now) : { ok: true };
  };

  /** One person's move in the game. A move that does not count writes nothing; the phone sees why in its next view. */
  const juegaEnSala = async (claveCruda: unknown, token: unknown, accion: unknown, now = Date.now()): Promise<Respuesta> => {
    const clave = limpiaClave(claveCruda);
    if (!clave) return { ok: false, error: NO_EXISTE };
    let sinLugar = false;
    const movida = await mueve(clave, (cada) => {
      const asiento = butacaDe(cada, token);
      sinLugar = !asiento;
      return asiento ? jugar(cada.sala, juegoDeSala(cada.sala.juego), asiento.id, accion, now) : null;
    });
    if (!movida.ok) return movida;
    if (sinLugar) return { ok: false, error: SIN_LUGAR };
    return { ok: true, foto: fotoPara(movida.lectura, { token }, now) };
  };

  /** A partida starts: content is loaded (the only I/O of a game) and the first state is written. */
  const arranca = async (clave: string, juego: Juego, mirador: Mirador, now: number): Promise<Respuesta> => {
    for (let intento = 0; intento < intentos; intento += 1) {
      const lectura = await lee(clave);
      if (!lectura) return { ok: false, error: NO_EXISTE };
      const puede = puedeEmpezar(lectura.sala, lectura.asientos, juego, now);
      if (!puede.ok) return puede;
      const seed = randomBytes(4).readUInt32BE(0);
      let contenido: Awaited<ReturnType<Juego["contenido"]>>;
      try {
        contenido = await juego.contenido({ seed, butacas: lectura.asientos.filter((asiento) => !asiento.fuera).length, vistos: lectura.sala.vistos });
      } catch (error) {
        console.error("[sala] no content for", juego.id, error);
        return { ok: false, error: `No pudimos armar la partida de ${juego.nombre}. Intenta de nuevo.` };
      }
      const despues = empezar(lectura.sala, lectura.asientos, juego, { ...contenido, seed }, now);
      if (!(await guarda(lectura.sala, despues))) {
        await respira(intento);
        continue;
      }
      await limpiaFuera(lectura.sala.id);
      const asientos = lectura.asientos.filter((asiento) => !asiento.fuera);
      return { ok: true, foto: fotoPara({ ...lectura, sala: despues, asientos }, mirador, now) };
    }
    return { ok: false, error: OTRA_VEZ };
  };

  /**
   * The organizer's orders. From the shared screen they come with the organizer's session; from a
   * phone, with the token of the seat that has the advance button.
   */
  const mandaEnSala = async (claveCruda: unknown, mirador: Mirador, orden: unknown, now = Date.now()): Promise<Respuesta> => {
    const clave = limpiaClave(claveCruda);
    if (!clave || !esOrden(orden)) return { ok: false, error: NO_EXISTE };
    const lectura = await lee(clave);
    if (!lectura) return { ok: false, error: NO_EXISTE };
    if (caduco(lectura.sala, now)) return { ok: false, error: CERRO };
    const { sala, asientos } = lectura;
    const quien = { userId: mirador.pantalla ? (mirador.userId ?? null) : null, butacaId: butacaDe(lectura, mirador.token)?.id ?? null };
    if (!puedeMandar(sala, asientos, quien)) return { ok: false, error: "Solo quien abrió la sala puede hacer eso." };
    const juego = juegoDeSala(sala.juego);
    const listo = (despues: Lectura | null): Respuesta => (despues ? { ok: true, foto: fotoPara(despues, mirador, now) } : { ok: false, error: NO_EXISTE });
    const movio = (movida: Movida): Respuesta => (movida.ok ? listo(movida.lectura) : movida);

    switch (orden.t) {
      case "listos": {
        const paso = listos(sala, asientos, juegos);
        if (!paso.ok) return paso;
        if (paso.paso === "empieza") return arranca(clave, paso.juego, mirador, now);
        return movio(await mueve(clave, (cada) => (cada.sala.fase === "sala" ? alMenu(cada.sala) : null)));
      }
      case "juego": {
        const elegido = juegoDeSala(orden.id);
        if (!elegido) return { ok: false, error: "Ese juego no está." };
        return arranca(clave, elegido, mirador, now);
      }
      case "otra":
        if (!juego || !terminado(sala, juego)) return { ok: false, error: "La partida no ha terminado." };
        return arranca(clave, juego, mirador, now);
      case "menu": {
        if (sala.fase === "juego" && !terminado(sala, juego)) return { ok: false, error: "La partida no ha terminado." };
        const movida = await mueve(clave, (cada) => (cada.sala.fase === "menu" ? null : alMenu(cada.sala)));
        if (!movida.ok) return movida;
        await limpiaFuera(sala.id);
        return listo(await lee(clave));
      }
      case "sigue":
        // The button was drawn for one step: a second tap, or a tap after the clock moved on, does nothing.
        return movio(await mueve(clave, (cada) => (cada.sala.version === orden.version ? seguir(cada.sala, juegoDeSala(cada.sala.juego), now) : null)));
      case "saca": {
        const asiento = asientos.find((cada) => cada.id === orden.butaca && !cada.fuera);
        const quitada = asiento ? await quita(lectura, asiento, now) : null;
        return quitada && !quitada.ok ? quitada : listo(await lee(clave));
      }
    }
  };

  return { abre: abreSala, mia: salaDe, foto: fotoDeSala, entra: entraASala, sale: saleDeSala, juega: juegaEnSala, manda: mandaEnSala };
};
