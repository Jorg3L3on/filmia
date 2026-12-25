/**
 * The contract between the game room («la sala», FIL-107) and a game played in it.
 *
 * The room knows nothing about any game. It keeps the seats, stores one JSON state with a version
 * number, checks who is asking, and calls the game. A game is a module of PURE functions with no
 * I/O and no clock of its own (`now` always comes in, in milliseconds), plus two React components.
 *
 *   start(seats, seed, content, now)      the first state of a partida
 *   apply(state, seatId, action, now)     the next state after one person's move; an action that
 *                                         does not count (wrong step, late, not theirs) returns the
 *                                         SAME state object, and the room writes nothing
 *   advance(state, now)                   the next state once a deadline has passed; the same
 *                                         object when nothing is due. Whoever polls calls it, so it
 *                                         must be idempotent: advance(advance(s, t), t) changes nothing
 *   view(state, viewer)                   what the shared screen or one seat may see, as plain JSON.
 *                                         It never carries anyone else's secrets
 *
 * Optional, for a room that feels better (a game without them still works):
 *   skip(state, now)                      the organizer taps the advance button; the same object
 *                                         when this step cannot be skipped
 *   leave(state, seatId, now)             a person left for good, so nobody waits for them
 *
 * The state must survive JSON.stringify/parse: no Date, Map, Set, undefined or functions in it.
 *
 * What the room reads from a view, all optional (`VistaBase`):
 *   reloj    the clock of the current step, which the room draws on every phone
 *   sigue    the label of the advance button while the organizer may move on
 *   fin      the partida is over: the room offers «Otra partida» and «Cambiar de juego»
 *   contesta whether people are still answering this step, so a phone shows its clock. Left out,
 *            the room takes a step with a clock and no advance button for one
 *
 * The components get a view and a way to send actions (`PropsPantalla`, `PropsTelefono`). The
 * shared screen never sends answers for anyone.
 *
 * Plugging a game in is one entry in `src/lib/juegos/sala/juegos.ts` (the module and how its
 * content is loaded, the only place with I/O) and one in `src/components/juegos/sala/juegos.tsx`
 * (its two components). A game written elsewhere with other names needs only a thin adapter there.
 */

/** A person in the room. `seat` is their place, which gives the color; `critter` their monstruito. */
export type Butaca = {
  id: string;
  nombre: string;
  critter: number;
  seat: number;
};

/** Who is looking: the shared screen, or one person's phone. */
export type Mirada = { tipo: "pantalla" } | { tipo: "butaca"; id: string };

export const PANTALLA: Mirada = { tipo: "pantalla" };

/** What the room reads from any view. Times are server milliseconds. */
export type VistaBase = {
  reloj?: { hasta: number; total: number } | null;
  sigue?: string | null;
  fin?: boolean;
  contesta?: boolean;
};

export type JuegoDeSala<Estado, Accion, Vista extends VistaBase, Contenido> = {
  start: (seats: readonly Butaca[], seed: number, content: Contenido, now: number) => Estado;
  apply: (state: Estado, seatId: string, action: Accion, now: number) => Estado;
  advance: (state: Estado, now: number) => Estado;
  view: (state: Estado, viewer: Mirada) => Vista;
  skip?: (state: Estado, now: number) => Estado;
  leave?: (state: Estado, seatId: string, now: number) => Estado;
};

/** A game as the room's registry holds it: who can play it and where its content comes from. */
export type JuegoRegistrado<Estado = unknown, Accion = unknown, Vista extends VistaBase = VistaBase, Contenido = unknown> = {
  id: string;
  nombre: string;
  /** One line under the name in the menu. */
  linea: string;
  minimo: number;
  maximo: number;
  modulo: JuegoDeSala<Estado, Accion, Vista, Contenido>;
  /**
   * The content of one partida: the only I/O of a game. `vistos` are the content ids the room
   * already used, so «Otra partida» deals others; `usados` are the ids this content uses.
   */
  contenido: (input: { seed: number; butacas: number; vistos: readonly string[] }) => Promise<{ contenido: Contenido; usados: string[] }>;
};

/**
 * The scoreboard and the final are the room's, so every game ends the same way
 * (`src/components/juegos/sala/Marcador.tsx` and `Final.tsx`). A game gives them these rows, most
 * points first.
 */
export type Fila = { id: string; puntos: number };

/**
 * One person at the final: their place (ties share it) and their award, with the reason as the
 * shared screen says it («le creyeron 3 veces») and as their own phone does («Te creyeron 3 veces.»).
 */
export type Premio = Fila & { lugar: number; premio: string; razonEl: string; razonTu: string; gesto: "ok" | "no" };

/** What a phone gets back from sending an action. */
export type Respuesta = { ok: true } | { ok: false; error: string };

export type PropsPantalla<Vista> = {
  vista: Vista;
  butacas: readonly Butaca[];
  /** The server's clock, in milliseconds. */
  ahora: () => number;
};

export type PropsTelefono<Vista, Accion> = {
  vista: Vista;
  yo: Butaca;
  butacas: readonly Butaca[];
  ahora: () => number;
  enviar: (accion: Accion) => Promise<Respuesta>;
};
