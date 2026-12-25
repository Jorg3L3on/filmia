import { planCaida } from "@/lib/juegos/caida";
import {
  currentCategory,
  currentPair,
  canSwap,
  finalComesNext,
  GRUPO_CATEGORIES,
  GRUPO_DEFAULT_CATEGORY_IDS,
  grupoReducer,
  playsForPot,
  podium,
  startPartida,
  type GrupoAction,
  type GrupoCore,
  type GrupoDecks,
  type GrupoFilm,
  type GrupoPlayer,
  type GrupoState,
} from "@/lib/juegos/grupo/core";
import { pisoDe } from "@/lib/juegos/grupo/mesa";
import type { Butaca, JuegoDeSala, Mirada, Premio, VistaBase } from "@/lib/juegos/sala/contrato";

/**
 * Mayor o menor in a game room (FIL-124): the group game's own engine (`grupoReducer`, the version 2
 * rules of «El bote») behind the room's contract. One shared screen draws the table and never answers;
 * whoever has the turn answers, decides and spends their wildcards on their own phone.
 *
 * Every step has a deadline, so one slow person never holds the room: a category card and a «Le toca
 * a…» card go on by themselves, a question without an answer is a miss, and a pot nobody decides on is
 * banked. Pure: `now` always comes in, and the films of a partida come in as its content.
 */

export const MAYOR_SALA_ID = "mayor-o-menor";
export const MAYOR_SALA_PATH = "/extras/mayor-o-menor/sala";
export const MAYOR_SALA_MINIMO = 2;
export const MAYOR_SALA_MAXIMO = 8;

/** What a room's partida is dealt: a short night of the four classic categories, with films everybody knows. */
export const MAYOR_SALA_SETUP = { categories: [...GRUPO_DEFAULT_CATEGORY_IDS], length: "corta", fame: "todos" } as const;

/** Seconds to answer: the clock on the table and on the phone of whoever plays. */
export const MAYOR_SALA_SEGUNDOS = 15;

/** How long each step waits, in milliseconds. */
export const TIEMPOS = {
  /** The category card. */
  categoria: 9_000,
  /** «Le toca a…» and «¡Rebote!». */
  turno: 7_000,
  responde: MAYOR_SALA_SEGUNDOS * 1000,
  /** After the number has landed: «Me planto» or «Sigo». */
  decide: 14_000,
  /** After the number has landed, when there is nothing to decide. */
  mira: 5_500,
  /** Past the number's own climb, before a phone may tell how it went: the shared screen asks about once a second. */
  aire: 1_100,
} as const;

export type Contenido = { decks: GrupoDecks };

export type Estado = {
  v: 1;
  g: GrupoState;
  /** Counts every change, so a tap drawn for one step never lands on the next. */
  n: number;
  /** When the step ends and how long its clock runs; null at the end. */
  hasta: number | null;
  total: number;
  /** From when a phone may tell how the answer went: by then the number has landed on the shared screen. */
  revela: number | null;
  /** The hidden number is still climbing on the shared screen: nothing to press until it lands. */
  cae: boolean;
};

export type Accion =
  | { t: "empieza" | "cambio" | "sigo" | "planto" | "sigue"; n: number }
  | { t: "responde"; n: number; guess: "higher" | "lower" }
  | { t: "reto"; n: number; rival: string };

type Comun = VistaBase & {
  juego: typeof MAYOR_SALA_ID;
  /** Whether the viewer plays in this partida. */
  juega: boolean;
  n: number;
};

export type Vista = Comun &
  (
    | {
        paso: "mesa";
        /** The partida as anyone may see it: no number that is still hidden, no film further ahead than the table draws. */
        estado: GrupoState;
        /** The seat that plays now. */
        turno: string | null;
        /** Whoever plays can still ask for another film («Cambio»). */
        cambio: boolean;
        /** The answer on screen was a hit with a pot at stake: «Me planto» or «Sigo». */
        decide: boolean;
        /** The number is still climbing on the shared screen. */
        cae: boolean;
        revela: number | null;
        /** The step's clock for every screen: the shared one draws it on the table, not as the room's bar. */
        tiempo: { hasta: number; total: number } | null;
      }
    | { paso: "final"; tabla: Premio[]; ganadores: string[] }
  );

/** The hit on screen leaves a pot to keep or to risk. */
const hayQueDecidir = (g: GrupoState) => g.phase === "reveal" && g.last?.ok === true && !g.last.steal && playsForPot(g.mode) && !finalComesNext(g);

/** How long the hidden number takes to land on the shared screen. */
const caidaMs = (g: GrupoState) => {
  const pair = currentPair(g);
  return pair ? Math.ceil(planCaida(pair[0].value, pair[1].value, pisoDe(currentCategory(g), pair[0].value)).total) : 0;
};

/** A film nobody will see again: its place in the deck stays, so every index after it means the same. */
const hueco = (film: GrupoFilm): GrupoFilm => ({ id: film.id, name: "", year: null, posterPath: null, posterAmbient: null, value: 0 });
const esHueco = (film: GrupoFilm) => film.name === "" && film.posterPath == null;

const sinHistoria = <T extends GrupoCore>(core: T): T => ({ ...core, plays: [], scores: [], shown: [] });

/** The room reads this state about once a second for every screen: the films already played leave it. */
const poda = (g: GrupoState): GrupoState => {
  let cambio = false;
  const decks: GrupoDecks = {};
  for (const [id, deck] of Object.entries(g.decks) as [keyof GrupoDecks, GrupoFilm[]][]) {
    // The film that just left still slides off the table.
    const desde = (g.cursor[id] ?? 0) - 1;
    const sobra = deck.some((film, index) => index < desde && !esHueco(film));
    decks[id] = sobra ? deck.map((film, index) => (index < desde && !esHueco(film) ? hueco(film) : film)) : deck;
    cambio ||= sobra;
  }
  // Nor does the night's history stay: the room deals its own films next time, and nothing here reads it back.
  const historia = g.plays?.length || g.scores?.length || g.shown.length || g.undo?.plays?.length || g.undo?.scores?.length || g.undo?.shown.length;
  if (!cambio && !historia) return g;
  return { ...sinHistoria(g), decks: cambio ? decks : g.decks, undo: g.undo ? sinHistoria(g.undo) : null };
};

/** The state after a change, with the clock of the step it is in. */
const conReloj = (antes: Estado, cruda: GrupoState, now: number): Estado => {
  const g = poda(cruda);
  const base = { v: 1 as const, g, n: antes.n + 1 };
  switch (g.phase) {
    case "intro":
      return { ...base, total: TIEMPOS.categoria, hasta: now + TIEMPOS.categoria, revela: null, cae: false };
    case "turn":
      return { ...base, total: TIEMPOS.turno, hasta: now + TIEMPOS.turno, revela: null, cae: false };
    case "ask":
      return { ...base, total: TIEMPOS.responde, hasta: now + TIEMPOS.responde, revela: null, cae: false };
    case "reveal": {
      // First the number climbs, and nobody presses anything; its own clock starts when it lands (`aterriza`).
      const revela = now + caidaMs(g) + TIEMPOS.aire;
      return { ...base, total: revela - now, hasta: revela, revela, cae: true };
    }
    case "end":
      return { ...base, total: 0, hasta: null, revela: null, cae: false };
  }
};

/** The number landed: now there is something to decide, or to look at. The step is the same one, so `n` stays. */
const aterriza = (state: Estado): Estado => {
  const total = hayQueDecidir(state.g) ? TIEMPOS.decide : TIEMPOS.mira;
  return { ...state, cae: false, total, hasta: (state.revela ?? state.hasta ?? 0) + total };
};

/** A change that keeps the clock running as it was. */
const sinReloj = (antes: Estado, g: GrupoState): Estado => ({ ...antes, g: poda(g), n: antes.n + 1 });

export const start = (seats: readonly Butaca[], seed: number, content: Contenido, now: number): Estado => {
  const partida = startPartida({
    id: `sala-${seed}`,
    setup: {
      names: seats.map((seat) => seat.nombre),
      categories: [...MAYOR_SALA_SETUP.categories],
      length: MAYOR_SALA_SETUP.length,
      fame: MAYOR_SALA_SETUP.fame,
      mode: "bote",
      timer: MAYOR_SALA_SEGUNDOS,
      critters: seats.map((seat) => seat.critter),
    },
    decks: content.decks,
    now: new Date(now),
  });
  if (partida.players.length !== seats.length) throw new Error("mayor-o-menor: a seat has no name to play with");
  // A player is their seat: the same id the room checks, the same color on every screen.
  const g: GrupoState = { ...partida, players: partida.players.map((player, index) => ({ ...player, id: seats[index]!.id, seat: seats[index]!.seat })) };
  return conReloj({ v: 1, g, n: 0, hasta: null, total: 0, revela: null, cae: false }, g, now);
};

const esAccion = (action: unknown): action is { t: string; n: number; guess?: unknown; rival?: unknown } =>
  typeof action === "object" && action !== null && typeof (action as { t?: unknown }).t === "string" && typeof (action as { n?: unknown }).n === "number";

export const apply = (state: Estado, seatId: string, action: unknown, now: number): Estado => {
  if (!esAccion(action) || action.n !== state.n) return state;
  const g = state.g;
  if (g.phase === "end" || g.players[g.turn]?.id !== seatId) return state;
  if (state.hasta != null && now >= state.hasta) return state;
  const mueve = (accion: GrupoAction, reloj = true): Estado => {
    const despues = grupoReducer(g, accion);
    return despues === g ? state : reloj ? conReloj(state, despues, now) : sinReloj(state, despues);
  };
  switch (action.t) {
    case "empieza":
      return g.phase === "intro" ? mueve({ type: "begin" }) : g.phase === "turn" ? mueve({ type: "start-turn" }) : state;
    case "responde":
      return g.phase === "ask" && (action.guess === "higher" || action.guess === "lower") ? mueve({ type: "answer", guess: action.guess }) : state;
    case "cambio":
      // Another film: the clock starts over with it.
      return g.phase === "ask" ? mueve({ type: "swap" }) : state;
    case "reto":
      return g.phase === "ask" && typeof action.rival === "string" ? mueve({ type: "duel", rivalId: action.rival }, false) : state;
    case "sigo":
      return !state.cae && hayQueDecidir(g) ? mueve({ type: "next" }) : state;
    case "planto":
      return !state.cae && hayQueDecidir(g) ? mueve({ type: "bank" }) : state;
    case "sigue":
      return !state.cae && g.phase === "reveal" && !hayQueDecidir(g) ? mueve({ type: "next" }) : state;
    default:
      return state;
  }
};

/** What happens when a step's clock runs out. A pot nobody decided on is banked: the careful choice. */
const alVencer = (g: GrupoState): GrupoAction | null => {
  switch (g.phase) {
    case "intro":
      return { type: "begin" };
    case "turn":
      return { type: "start-turn" };
    case "ask":
      return { type: "timeout" };
    case "reveal":
      return hayQueDecidir(g) ? { type: "bank" } : { type: "next" };
    case "end":
      return null;
  }
};

export const advance = (state: Estado, now: number): Estado => {
  if (state.hasta == null || now < state.hasta) return state;
  if (state.cae) {
    const visto = aterriza(state);
    // Someone asked long after: the step's own clock may be over too.
    return visto.hasta != null && now >= visto.hasta ? advance(visto, now) : visto;
  }
  const accion = alVencer(state.g);
  if (!accion) return state;
  const despues = grupoReducer(state.g, accion);
  // Nothing to move on to: the clock stops instead of asking the engine forever.
  return despues === state.g ? { ...state, hasta: null } : conReloj(state, despues, now);
};

/** The organizer's button: only where people are looking, never while someone answers or decides. */
export const skip = (state: Estado, now: number): Estado => {
  const g = state.g;
  const accion: GrupoAction | null = g.phase === "intro" ? { type: "begin" } : g.phase === "turn" ? { type: "start-turn" } : g.phase === "reveal" && !state.cae && !hayQueDecidir(g) ? { type: "next" } : null;
  if (!accion) return state;
  const despues = grupoReducer(g, accion);
  return despues === g ? state : conReloj(state, despues, now);
};

/** A person left for good: their turn passes and they leave the scoreboard. The last one ends the partida. */
export const leave = (state: Estado, seatId: string, now: number): Estado => {
  let g = state.g;
  if (g.phase === "end" || !g.players.some((player) => player.id === seatId)) return state;
  if (g.players.length <= 1) return conReloj(state, grupoReducer(g, { type: "finish" }), now);
  // What is on screen is settled first: a hit keeps its pot.
  if (g.phase === "reveal") g = grupoReducer(g, hayQueDecidir(g) ? { type: "bank" } : { type: "next" });
  if (g.phase === "end") return conReloj(state, g, now);
  const jugaba = g.players[g.turn]?.id === seatId;
  const sin = grupoReducer(g, { type: "remove-player", playerId: seatId });
  if (sin === g) return g === state.g ? state : conReloj(state, g, now);
  // Whoever inherits the turn gets a whole clock; a watcher leaving changes nobody's time.
  return jugaba || g !== state.g ? conReloj(state, sin, now) : sinReloj(state, sin);
};

// ---------------------------------------------------------------------------
// What each screen sees
// ---------------------------------------------------------------------------

/** How far ahead of the film on view the table draws: the hidden one, the next (to preload) and the category card's wall. */
const ADELANTE = 5;

/**
 * The partida for the screens: only the films the table draws, and no number that is still hidden
 * (nor its year, where the year is the answer). Indexes stay, so the cursor means the same.
 */
export const publico = (g: GrupoState): GrupoState => {
  const id = currentCategory(g);
  const at = g.cursor[id] ?? 0;
  // While the question is up the hidden film keeps its number; once answered, only the ones after it do.
  const oculta = g.phase === "reveal" || g.phase === "end" ? at + 2 : at + 1;
  const sinAnio = GRUPO_CATEGORIES[id].hidesYear === true;
  const deck = (g.decks[id] ?? []).slice(0, at + ADELANTE + 1).map((film, index) => {
    if (index < at - 1) return null;
    return index >= oculta ? { ...film, value: 0, ...(sinAnio ? { year: null } : {}) } : film;
  });
  return { ...sinHistoria(g), decks: { [id]: deck as GrupoFilm[] }, undo: g.undo ? sinHistoria(g.undo) : null };
};

const veces = (n: number) => (n === 1 ? "1 vez" : `${n} veces`);
const puntosDe = (n: number) => (n === 1 ? "1 punto" : `${n} puntos`);

type Medalla = { premio: string; de: (player: GrupoPlayer, g: GrupoState) => number; el: (n: number) => string; tu: (n: number) => string; gesto: "ok" | "no" };

const deMomento = (momento: { playerId: string; points: number } | null | undefined, player: GrupoPlayer) => (momento?.playerId === player.id ? momento.points : 0);

/** The awards of the night, from what the partida counted. In this order when two fit the same person. */
const MEDALLAS: readonly Medalla[] = [
  { premio: "Bote más grande", de: (player, g) => deMomento(g.bestPot, player), el: (n) => `guardó un bote de ${n}`, tu: (n) => `Guardaste un bote de ${n}.`, gesto: "ok" },
  { premio: "Mejor rebote", de: (player, g) => deMomento(g.bestSteal, player), el: (n) => `se llevó ${n} de rebote`, tu: (n) => `Te llevaste ${n} de rebote.`, gesto: "ok" },
  { premio: "Foto finish", de: (player) => player.photos ?? 0, el: (n) => `acertó ${veces(n)} con los números casi empatados`, tu: (n) => `Acertaste ${veces(n)} con los números casi empatados.`, gesto: "ok" },
  { premio: "Más aciertos", de: (player) => player.hits, el: (n) => `acertó ${veces(n)}`, tu: (n) => `Acertaste ${veces(n)}.`, gesto: "ok" },
  { premio: "Sin miedo", de: (player) => player.pushes ?? 0, el: (n) => `arriesgó el bote ${veces(n)}`, tu: (n) => `Arriesgaste el bote ${veces(n)}.`, gesto: "ok" },
  { premio: "El bote que más dolió", de: (player, g) => deMomento(g.worstLoss, player), el: (n) => `perdió un bote de ${n}`, tu: (n) => `Perdiste un bote de ${n}. Con cariño.`, gesto: "no" },
];

const BUEN_OJO: Medalla = { premio: "Buen ojo", de: (player) => player.hits, el: (n) => `acertó ${veces(n)}`, tu: (n) => `Acertaste ${veces(n)}.`, gesto: "ok" };
const CONSUELO = { premio: "Buen público", razonEl: "jugó hasta el final", razonTu: "Jugaste hasta el final.", gesto: "ok" as const };

/**
 * One award for each person, most points first (ties: the longest streak, as on the group podium).
 * Each award goes to whoever has the most of it among those still without one.
 */
export const premiosDe = (g: GrupoState): Premio[] => {
  const tabla = podium(g.players);
  const dado = new Map<string, Medalla>();
  for (const medalla of MEDALLAS) {
    const mejor = tabla.filter((player) => !dado.has(player.id) && medalla.de(player, g) > 0).sort((a, b) => medalla.de(b, g) - medalla.de(a, g))[0];
    if (mejor) dado.set(mejor.id, medalla);
  }
  return tabla.map((player) => {
    const medalla = dado.get(player.id) ?? (player.hits > 0 ? BUEN_OJO : null);
    const fila = { id: player.id, puntos: player.points, lugar: player.rank };
    // Whoever wins without a record of their own (a «Reto» somebody lost to them) is still the one who won.
    if (!medalla && player.rank === 1 && player.points > 0)
      return { ...fila, premio: "Primer lugar", razonEl: `sumó ${puntosDe(player.points)}`, razonTu: `Sumaste ${puntosDe(player.points)}.`, gesto: "ok" as const };
    if (!medalla) return { ...fila, ...CONSUELO };
    const n = medalla.de(player, g);
    return { ...fila, premio: medalla.premio, razonEl: medalla.el(n), razonTu: medalla.tu(n), gesto: medalla.gesto };
  });
};

const SIGUE: Partial<Record<GrupoState["phase"], string>> = { intro: "Empezar", turn: "Empezar" };

export const view = (state: Estado, viewer: Mirada): Vista => {
  const g = state.g;
  const comun: Comun = {
    juego: MAYOR_SALA_ID,
    juega: viewer.tipo === "butaca" && g.players.some((player) => player.id === viewer.id),
    n: state.n,
    reloj: null,
    sigue: null,
    fin: g.phase === "end",
  };
  if (g.phase === "end") {
    const tabla = premiosDe(g);
    return { ...comun, paso: "final", tabla, ganadores: tabla.filter((fila) => fila.lugar === 1).map((fila) => fila.id) };
  }
  const decide = hayQueDecidir(g);
  const turno = g.players[g.turn]?.id ?? null;
  const tiempo = state.hasta != null ? { hasta: state.hasta, total: state.total } : null;
  return {
    ...comun,
    // While someone answers, the table's own clock is the only one on the shared screen; while the number climbs, none.
    reloj: state.cae || (viewer.tipo === "pantalla" && g.phase === "ask") ? null : tiempo,
    // Whoever plays has their own button for it; the organizer's is for when that person is slow.
    sigue: viewer.tipo === "butaca" && viewer.id === turno ? null : g.phase === "reveal" ? (decide || state.cae ? null : "Seguir") : (SIGUE[g.phase] ?? null),
    paso: "mesa",
    estado: publico(g),
    turno,
    cambio: canSwap(g),
    decide,
    cae: state.cae,
    revela: state.revela,
    tiempo,
  };
};

/** Every film of a partida's decks, for the room to deal others next time. */
export const usadosDe = (decks: GrupoDecks) => Object.values(decks).flatMap((deck) => (deck ?? []).map((film) => film.id));

/** Whether these decks can carry a partida: at least one category with a pair to ask about. */
export const hayPartida = (decks: GrupoDecks) => MAYOR_SALA_SETUP.categories.some((id) => (decks[id]?.length ?? 0) >= 2);

export const mayorEnSala: JuegoDeSala<Estado, unknown, Vista, Contenido> = { start, apply, advance, view, skip, leave };
