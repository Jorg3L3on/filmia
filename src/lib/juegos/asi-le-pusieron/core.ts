import { seededShuffle } from "@/lib/juegos/seed";
import type { Butaca, Fila, JuegoDeSala, Mirada, Premio, VistaBase } from "@/lib/juegos/sala/contrato";
import { limpiaInvento, mismoTitulo, normalizaTitulo } from "@/lib/juegos/asi-le-pusieron/titulos";

/**
 * «Así le pusieron» (FIL-107), pure: the game as the room's contract asks for it.
 *
 * Part one, four rounds: the title a film got in Spain is on the shared screen and every phone
 * chooses the film among four posters. One point for the right one; speed gives nothing.
 * Part two, four rounds: a film with its Mexican title is on the screen and everyone invents how
 * it was titled in Spain. The inventions are mixed with the real title and everyone votes for the
 * one they think is real: 2 points for finding it, 1 for each person who picks yours. The last
 * round counts double. A scoreboard comes between the parts and before the last round.
 *
 * Every step has a deadline, so one slow person never holds the room; the steps where people only
 * look (a reveal, the scoreboard) also move on when the organizer taps.
 */

export const ASI_ID = "asi-le-pusieron";
export const ASI_PATH = "/extras/asi-le-pusieron";
export const RONDAS = 4;
export const OPCIONES_POSTER = 4;
export const INVENTO_MAXIMO = 60;

/** How long each step waits, in milliseconds. */
export const TIEMPOS = {
  elige: 20_000,
  "revela-poster": 9_000,
  marcador: 15_000,
  inventa: 60_000,
  vota: 40_000,
  "revela-invento": 30_000,
} as const;

/** A film of the pool: its Mexican title, the one it got in Spain and its poster. */
export type Peli = { id: string; mx: string; es: string; poster: string | null; anio: number | null };

/** One partida's films: the four to recognize, each with its three decoys, and the four to retitle. */
export type Contenido = {
  posters: { correcta: Peli; otras: Peli[] }[];
  inventos: Peli[];
};

export type Paso = "elige" | "revela-poster" | "marcador" | "inventa" | "vota" | "revela-invento" | "final";

type Opcion = { id: string; texto: string; real: boolean; autores: string[] };

type Cuenta = { posters: number; hallo: number; engano: number; cayo: number };

export type Estado = {
  v: 1;
  seed: number;
  butacas: Butaca[];
  /** Seat ids of the people who left. */
  fuera: string[];
  /** Part one: the film to find and the four posters in the order every phone shows them. */
  posters: { correcta: Peli; opciones: Peli[] }[];
  inventos: Peli[];
  parte: 1 | 2;
  ronda: number;
  paso: Paso;
  /** When the step ends and how long it lasts; null at the end. */
  hasta: number | null;
  total: number;
  puntos: Record<string, number>;
  cuenta: Record<string, Cuenta>;
  /** This round: the poster each person chose (part one). */
  elecciones: Record<string, string>;
  /** This round: what each person invented, who was told theirs was the real one, the options and the votes (part two). */
  textos: Record<string, string>;
  avisos: Record<string, "real">;
  opciones: Opcion[];
  votos: Record<string, string>;
  /** Points each person made in the round on screen. */
  gano: Record<string, number>;
};

export type Accion =
  | { t: "elige"; ronda: number; peli: string }
  | { t: "inventa"; ronda: number; texto: string }
  | { t: "vota"; ronda: number; opcion: string };

type PeliVista = { id: string; mx: string; poster: string | null; anio: number | null };

type Comun = VistaBase & {
  juego: typeof ASI_ID;
  parte: 1 | 2;
  ronda: number;
  rondas: number;
  /** This round counts double. */
  doble: boolean;
  /** Whether the viewer plays in this partida. */
  juega: boolean;
  /** The seats still playing this partida, in the order of their places. */
  jugadores: string[];
  /** Who is done with this step, and how many are not. */
  listos: string[];
  faltan: number;
};

export type { Fila, Premio };

export type Vista = Comun &
  (
    | { paso: "elige"; es: string; opciones: PeliVista[]; mia: string | null }
    | { paso: "revela-poster"; es: string; correcta: PeliVista; opciones: PeliVista[]; mia: string | null; atinaron: string[]; fallaron: string[] }
    | { paso: "marcador"; titulo: string; tabla: Fila[] }
    | { paso: "inventa"; peli: PeliVista; mio: string | null; aviso: "real" | null }
    | { paso: "vota"; peli: PeliVista; opciones: { id: string; texto: string; mia: boolean }[]; voto: string | null; puedo: boolean }
    | { paso: "revela-invento"; peli: PeliVista; opciones: { id: string; texto: string; real: boolean; autores: string[]; votos: string[] }[]; gano: Record<string, number>; voto: string | null }
    | { paso: "final"; tabla: Premio[]; ganadores: string[] }
  );

const peliVista = ({ id, mx, poster, anio }: Peli): PeliVista => ({ id, mx, poster, anio });

const activos = (state: Estado) => state.butacas.filter((butaca) => !state.fuera.includes(butaca.id));

const esUltima = (state: Estado) => state.parte === 2 && state.ronda === RONDAS - 1;

const conPaso = (state: Estado, paso: Paso, now: number, extra: Partial<Estado> = {}): Estado => {
  const total = paso === "final" ? 0 : TIEMPOS[paso];
  return { ...state, ...extra, paso, total, hasta: paso === "final" ? null : now + total };
};

const rondaLimpia = { elecciones: {}, textos: {}, avisos: {}, opciones: [], votos: {}, gano: {} } satisfies Partial<Estado>;

export const start = (seats: readonly Butaca[], seed: number, content: Contenido, now: number): Estado => {
  const butacas = seats.map(({ id, nombre, critter, seat }) => ({ id, nombre, critter, seat }));
  const base: Estado = {
    v: 1,
    seed,
    butacas,
    fuera: [],
    posters: content.posters.slice(0, RONDAS).map((ronda, index) => ({
      correcta: ronda.correcta,
      opciones: seededShuffle([ronda.correcta, ...ronda.otras.slice(0, OPCIONES_POSTER - 1)], `${seed}:poster:${index}`),
    })),
    inventos: content.inventos.slice(0, RONDAS),
    parte: 1,
    ronda: 0,
    paso: "elige",
    hasta: null,
    total: 0,
    puntos: Object.fromEntries(butacas.map((butaca) => [butaca.id, 0])),
    cuenta: Object.fromEntries(butacas.map((butaca) => [butaca.id, { posters: 0, hallo: 0, engano: 0, cayo: 0 }])),
    ...rondaLimpia,
  };
  return conPaso(base, "elige", now);
};

const suma = (state: Estado, ganancias: Record<string, number>, cuenta: (antes: Cuenta, id: string) => Cuenta): Pick<Estado, "puntos" | "cuenta" | "gano"> => ({
  gano: ganancias,
  puntos: Object.fromEntries(Object.entries(state.puntos).map(([id, puntos]) => [id, puntos + (ganancias[id] ?? 0)])),
  cuenta: Object.fromEntries(Object.entries(state.cuenta).map(([id, antes]) => [id, cuenta(antes, id)])),
});

/** Part one closes: one point to everyone who chose the right poster. */
const cierraPosters = (state: Estado, now: number): Estado => {
  const correcta = state.posters[state.ronda]!.correcta.id;
  const bien = (id: string) => state.elecciones[id] === correcta;
  const ganancias = Object.fromEntries(state.butacas.map((butaca) => [butaca.id, bien(butaca.id) ? 1 : 0]));
  return conPaso(state, "revela-poster", now, suma(state, ganancias, (antes, id) => (bien(id) ? { ...antes, posters: antes.posters + 1 } : antes)));
};

/** The inventions, equal ones merged, mixed with the real title. */
const armaOpciones = (state: Estado): Opcion[] => {
  const real = state.inventos[state.ronda]!.es;
  const juntas = new Map<string, { texto: string; autores: string[] }>();
  for (const butaca of state.butacas) {
    const texto = state.textos[butaca.id];
    if (!texto) continue;
    const llave = normalizaTitulo(texto);
    const ya = juntas.get(llave);
    if (ya) ya.autores.push(butaca.id);
    else juntas.set(llave, { texto, autores: [butaca.id] });
  }
  const todas = [{ texto: real, real: true, autores: [] as string[] }, ...[...juntas.values()].map((cada) => ({ ...cada, real: false }))];
  return seededShuffle(todas, `${state.seed}:invento:${state.ronda}`).map((opcion, index) => ({ id: `o${index}`, ...opcion }));
};

const opcionesDe = (opciones: readonly Opcion[], id: string) => opciones.filter((opcion) => !opcion.autores.includes(id));

/** A person votes when there is something to choose: at least two options that are not theirs. */
const votantes = (state: Estado) => activos(state).filter((butaca) => opcionesDe(state.opciones, butaca.id).length >= 2);

/** Part two closes: 2 points for the real one, 1 to each author for each person who fell; double in the last round. */
const cierraVotos = (state: Estado, now: number): Estado => {
  const vale = esUltima(state) ? 2 : 1;
  const ganancias: Record<string, number> = Object.fromEntries(state.butacas.map((butaca) => [butaca.id, 0]));
  const cambios: Record<string, Partial<Cuenta>> = {};
  const cuenta = (id: string, campo: keyof Cuenta) => {
    cambios[id] = { ...cambios[id], [campo]: (cambios[id]?.[campo] ?? 0) + 1 };
  };
  for (const [votante, elegida] of Object.entries(state.votos)) {
    const opcion = state.opciones.find((cada) => cada.id === elegida);
    if (!opcion || !(votante in ganancias)) continue;
    if (opcion.real) {
      ganancias[votante]! += 2 * vale;
      cuenta(votante, "hallo");
      continue;
    }
    cuenta(votante, "cayo");
    for (const autor of opcion.autores) {
      if (!(autor in ganancias)) continue;
      ganancias[autor]! += vale;
      cuenta(autor, "engano");
    }
  }
  return conPaso(
    state,
    "revela-invento",
    now,
    suma(state, ganancias, (antes, id) => ({
      posters: antes.posters,
      hallo: antes.hallo + (cambios[id]?.hallo ?? 0),
      engano: antes.engano + (cambios[id]?.engano ?? 0),
      cayo: antes.cayo + (cambios[id]?.cayo ?? 0),
    })),
  );
};

const aVotar = (state: Estado, now: number): Estado => {
  const conOpciones = { ...state, opciones: armaOpciones(state), votos: {} };
  // Nothing to choose from (nobody wrote, or one invention only): straight to the real title.
  return votantes(conOpciones).length === 0 ? cierraVotos(conOpciones, now) : conPaso(conOpciones, "vota", now);
};

/** The step after the one on screen, as when its deadline passes. */
const siguiente = (state: Estado, now: number): Estado => {
  switch (state.paso) {
    case "elige":
      return cierraPosters(state, now);
    case "revela-poster":
      return state.ronda + 1 < RONDAS ? conPaso(state, "elige", now, { ...rondaLimpia, ronda: state.ronda + 1 }) : conPaso(state, "marcador", now, { ...rondaLimpia });
    case "marcador":
      return state.parte === 1 ? conPaso(state, "inventa", now, { ...rondaLimpia, parte: 2, ronda: 0 }) : conPaso(state, "inventa", now, { ...rondaLimpia, ronda: state.ronda + 1 });
    case "inventa":
      return aVotar(state, now);
    case "vota":
      return cierraVotos(state, now);
    case "revela-invento":
      if (state.ronda + 1 >= RONDAS) return conPaso(state, "final", now);
      // The scoreboard comes back before the last round, the one that counts double.
      return state.ronda + 2 === RONDAS ? conPaso(state, "marcador", now) : conPaso(state, "inventa", now, { ...rondaLimpia, ronda: state.ronda + 1 });
    case "final":
      return state;
  }
};

/** When everyone who can answer has answered, the step closes without waiting for the clock. */
const siTodos = (state: Estado, now: number): Estado => {
  const gente = activos(state);
  if (gente.length === 0) return state;
  if (state.paso === "elige" && gente.every((butaca) => state.elecciones[butaca.id])) return cierraPosters(state, now);
  if (state.paso === "inventa" && gente.every((butaca) => state.textos[butaca.id])) return aVotar(state, now);
  if (state.paso === "vota" && votantes(state).every((butaca) => state.votos[butaca.id])) return cierraVotos(state, now);
  return state;
};

const esAccion = (action: unknown): action is { t: string; ronda: number; [campo: string]: unknown } =>
  typeof action === "object" && action !== null && typeof (action as { t?: unknown }).t === "string" && typeof (action as { ronda?: unknown }).ronda === "number";

export const apply = (state: Estado, seatId: string, action: unknown, now: number): Estado => {
  if (!esAccion(action) || action.ronda !== state.ronda) return state;
  if (!activos(state).some((butaca) => butaca.id === seatId)) return state;
  if (state.hasta != null && now >= state.hasta) return state;

  if (action.t === "elige" && state.paso === "elige") {
    const peli = action.peli;
    if (typeof peli !== "string" || !state.posters[state.ronda]!.opciones.some((opcion) => opcion.id === peli)) return state;
    if (state.elecciones[seatId] === peli) return state;
    return siTodos({ ...state, elecciones: { ...state.elecciones, [seatId]: peli } }, now);
  }

  if (action.t === "inventa" && state.paso === "inventa") {
    if (state.textos[seatId]) return state;
    const texto = limpiaInvento(action.texto, INVENTO_MAXIMO);
    if (!texto) return state;
    // Whoever writes the real title is told so and writes another.
    if (mismoTitulo(texto, state.inventos[state.ronda]!.es)) return state.avisos[seatId] === "real" ? state : { ...state, avisos: { ...state.avisos, [seatId]: "real" } };
    const avisos = Object.fromEntries(Object.entries(state.avisos).filter(([id]) => id !== seatId));
    return siTodos({ ...state, textos: { ...state.textos, [seatId]: texto }, avisos }, now);
  }

  if (action.t === "vota" && state.paso === "vota") {
    if (state.votos[seatId]) return state;
    const mias = opcionesDe(state.opciones, seatId);
    if (mias.length < 2 || !mias.some((opcion) => opcion.id === action.opcion)) return state;
    return siTodos({ ...state, votos: { ...state.votos, [seatId]: action.opcion as string } }, now);
  }

  return state;
};

export const advance = (state: Estado, now: number): Estado => (state.hasta != null && now >= state.hasta ? siguiente(state, now) : state);

const SE_SALTA: readonly Paso[] = ["revela-poster", "marcador", "revela-invento"];

/** The organizer's button: only where people are looking, never while they answer. */
export const skip = (state: Estado, now: number): Estado => (SE_SALTA.includes(state.paso) ? siguiente(state, now) : state);

export const leave = (state: Estado, seatId: string, now: number): Estado => {
  if (state.fuera.includes(seatId) || !state.butacas.some((butaca) => butaca.id === seatId)) return state;
  return siTodos({ ...state, fuera: [...state.fuera, seatId] }, now);
};

/** The scoreboard: most points first; ties keep the order of the seats. */
export const tablaDe = (state: Estado): Fila[] =>
  state.butacas
    .map((butaca, index) => ({ id: butaca.id, puntos: state.puntos[butaca.id] ?? 0, index }))
    .sort((a, b) => b.puntos - a.puntos || a.index - b.index)
    .map(({ id, puntos }) => ({ id, puntos }));

const veces = (n: number) => (n === 1 ? "1 vez" : `${n} veces`);

type Medalla = { campo: keyof Cuenta; premio: string; el: (n: number) => string; tu: (n: number) => string; gesto: "ok" | "no" };

/** The awards, from what the partida counted. In this order when two fit the same person. */
const MEDALLAS: readonly Medalla[] = [
  { campo: "engano", premio: "Boca de oro", el: (n) => `le creyeron ${veces(n)}`, tu: (n) => `Te creyeron ${veces(n)}.`, gesto: "ok" },
  { campo: "hallo", premio: "Detector de mentiras", el: (n) => `halló el título de verdad ${veces(n)}`, tu: (n) => `Hallaste el título de verdad ${veces(n)}.`, gesto: "ok" },
  { campo: "posters", premio: "Ojo de cartelera", el: (n) => (n === 1 ? "reconoció 1 película" : `reconoció ${n} películas`), tu: (n) => (n === 1 ? "Reconociste 1 película." : `Reconociste ${n} películas.`), gesto: "ok" },
  { campo: "cayo", premio: "Se cree todo", el: (n) => `cayó ${veces(n)}`, tu: (n) => `Caíste ${veces(n)}. Con cariño.`, gesto: "no" },
];

const CONSUELO = { premio: "Buen público", razonEl: "jugó hasta el final", razonTu: "Jugaste hasta el final.", gesto: "ok" as const };

/**
 * One award for each person. First each award goes to whoever has the most of it among those
 * still without one; whoever is left gets the award of what they did most.
 */
export const premiosDe = (state: Estado): Premio[] => {
  const tabla = tablaDe(state);
  const dado = new Map<string, Medalla>();
  for (const medalla of MEDALLAS) {
    const mejor = tabla
      .filter((fila) => !dado.has(fila.id) && (state.cuenta[fila.id]?.[medalla.campo] ?? 0) > 0)
      .sort((a, b) => state.cuenta[b.id]![medalla.campo] - state.cuenta[a.id]![medalla.campo])[0];
    if (mejor) dado.set(mejor.id, medalla);
  }
  for (const fila of tabla) {
    if (dado.has(fila.id)) continue;
    const cuenta = state.cuenta[fila.id];
    const suya = MEDALLAS.filter((medalla) => (cuenta?.[medalla.campo] ?? 0) > 0).sort((a, b) => cuenta![b.campo] - cuenta![a.campo])[0];
    if (suya) dado.set(fila.id, suya);
  }
  let lugar = 0;
  return tabla.map((fila, index) => {
    if (index === 0 || fila.puntos < tabla[index - 1]!.puntos) lugar = index + 1;
    const medalla = dado.get(fila.id);
    const n = medalla ? state.cuenta[fila.id]![medalla.campo] : 0;
    return medalla
      ? { ...fila, lugar, premio: medalla.premio, razonEl: medalla.el(n), razonTu: medalla.tu(n), gesto: medalla.gesto }
      : { ...fila, lugar, ...CONSUELO };
  });
};

const SIGUE: Partial<Record<Paso, (state: Estado) => string>> = {
  "revela-poster": (state) => (state.ronda + 1 < RONDAS ? "Siguiente" : "Ver el marcador"),
  marcador: (state) => (state.parte === 1 ? "A inventar" : "Jugar la última"),
  "revela-invento": (state) => (state.ronda + 1 >= RONDAS ? "Ver quién ganó" : state.ronda + 2 === RONDAS ? "Ver el marcador" : "Siguiente"),
};

export const view = (state: Estado, viewer: Mirada): Vista => {
  const yo = viewer.tipo === "butaca" && state.butacas.some((butaca) => butaca.id === viewer.id) ? viewer.id : null;
  const gente = activos(state);
  const hecho = (id: string) => (state.paso === "elige" ? id in state.elecciones : state.paso === "inventa" ? id in state.textos : state.paso === "vota" ? id in state.votos : true);
  const esperados = state.paso === "vota" ? votantes(state) : gente;
  const comun: Comun = {
    juego: ASI_ID,
    parte: state.parte,
    ronda: state.ronda,
    rondas: RONDAS,
    doble: esUltima(state),
    juega: yo != null,
    jugadores: gente.map((butaca) => butaca.id),
    listos: state.butacas.filter((butaca) => hecho(butaca.id)).map((butaca) => butaca.id),
    faltan: esperados.filter((butaca) => !hecho(butaca.id)).length,
    reloj: state.hasta != null ? { hasta: state.hasta, total: state.total } : null,
    sigue: SIGUE[state.paso]?.(state) ?? null,
    fin: state.paso === "final",
  };
  switch (state.paso) {
    case "elige": {
      const ronda = state.posters[state.ronda]!;
      return { ...comun, paso: "elige", es: ronda.correcta.es, opciones: yo ? ronda.opciones.map(peliVista) : [], mia: yo ? (state.elecciones[yo] ?? null) : null };
    }
    case "revela-poster": {
      const ronda = state.posters[state.ronda]!;
      const bien = (id: string) => state.elecciones[id] === ronda.correcta.id;
      return {
        ...comun,
        paso: "revela-poster",
        es: ronda.correcta.es,
        correcta: peliVista(ronda.correcta),
        opciones: ronda.opciones.map(peliVista),
        mia: yo ? (state.elecciones[yo] ?? null) : null,
        atinaron: state.butacas.filter((butaca) => bien(butaca.id)).map((butaca) => butaca.id),
        fallaron: gente.filter((butaca) => !bien(butaca.id)).map((butaca) => butaca.id),
      };
    }
    case "marcador":
      return { ...comun, paso: "marcador", titulo: state.parte === 1 ? "Ahora les toca inventar" : "Falta una y vale doble", tabla: tablaDe(state) };
    case "inventa":
      return { ...comun, paso: "inventa", peli: peliVista(state.inventos[state.ronda]!), mio: yo ? (state.textos[yo] ?? null) : null, aviso: yo ? (state.avisos[yo] ?? null) : null };
    case "vota":
      return {
        ...comun,
        paso: "vota",
        peli: peliVista(state.inventos[state.ronda]!),
        opciones: state.opciones.map((opcion) => ({ id: opcion.id, texto: opcion.texto, mia: yo != null && opcion.autores.includes(yo) })),
        voto: yo ? (state.votos[yo] ?? null) : null,
        puedo: yo != null && votantes(state).some((butaca) => butaca.id === yo),
      };
    case "revela-invento":
      return {
        ...comun,
        paso: "revela-invento",
        peli: peliVista(state.inventos[state.ronda]!),
        opciones: state.opciones.map((opcion) => ({
          ...opcion,
          votos: state.butacas.filter((butaca) => state.votos[butaca.id] === opcion.id).map((butaca) => butaca.id),
        })),
        gano: state.gano,
        voto: yo ? (state.votos[yo] ?? null) : null,
      };
    case "final": {
      const tabla = premiosDe(state);
      return { ...comun, paso: "final", tabla, ganadores: tabla.filter((fila) => fila.lugar === 1).map((fila) => fila.id) };
    }
  }
};

export const asiLePusieron: JuegoDeSala<Estado, unknown, Vista, Contenido> = { start, apply, advance, view, skip, leave };
