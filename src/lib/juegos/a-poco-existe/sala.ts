/**
 * «¿A poco existe?» con la forma que pide la sala (el contrato de `JuegoDeSala`): las mismas
 * funciones puras de `core`, con los nombres de la sala. Aquí no se importa nada de la sala: los
 * tipos van declarados en este archivo y coinciden por forma, no por nombre.
 */
import { seededShuffle } from "@/lib/juegos/seed";
import {
  advance,
  APE_RESERVE,
  apply,
  skip,
  start,
  view,
  type ApeAction,
  type ApeContent,
  type ApeFilm,
  type ApeScreenView,
  type ApeSeatView,
  type ApeState,
  type ApeTiming,
} from "./core";

export type ApeButaca = {
  id: string;
  nombre: string;
  critter: number;
  seat: number;
};

export type ApeMirada = { tipo: "pantalla" } | { tipo: "butaca"; id: string };

/**
 * What the room reads from any view: the clock, the organizer's button, whether it is over and
 * whether people are still answering (so a phone keeps its clock even with the button showing).
 */
type DeSala = {
  reloj: { hasta: number; total: number } | null;
  sigue: string | null;
  fin: boolean;
  contesta: boolean;
};

export type ApeVistaPantalla = ApeScreenView & DeSala;
export type ApeVistaButaca = ApeSeatView & DeSala;
/** `null`: quien mira no está sentado en esta partida. */
export type ApeVista = ApeVistaPantalla | ApeVistaButaca | null;

/** The shared screen, when the organizer runs the room from it: a button for every step. */
const siguePantalla = (vista: ApeScreenView): string | null => {
  switch (vista.phase) {
    case "rules":
      return "Empezar";
    case "write":
      return "Seguir sin esperar";
    case "vote":
      return "Cerrar la votación";
    case "reveal":
      return vista.card.n < vista.card.total ? "Siguiente" : "Ver el marcador";
    case "scores":
      return "Ver el final";
    default:
      return null;
  }
};

/**
 * A phone already has «Empezar», «Siguiente» and «Ver el final» of its own, for anyone. The room's
 * button (which only the organizer gets) is for not waiting on the others, and it only shows once
 * that person has nothing left to do in the step: under a form it would be tapped by mistake.
 */
const sigueButaca = (vista: ApeSeatView): string | null => {
  if (vista.phase === "write")
    return vista.mine.length >= vista.perSeat ? "Seguir sin esperar" : null;
  if (vista.phase === "vote")
    return vista.own || vista.vote !== null ? "Cerrar la votación" : null;
  return null;
};

const deSala = (vista: ApeScreenView | ApeSeatView): DeSala => ({
  reloj:
    vista.deadline !== null && vista.phaseMs !== null
      ? { hasta: vista.deadline, total: vista.phaseMs }
      : null,
  sigue: vista.viewer === "screen" ? siguePantalla(vista) : sigueButaca(vista),
  fin: vista.phase === "end",
  contesta: vista.phase === "write" || vista.phase === "vote",
});

const idDeSala = (film: ApeFilm) => `a-poco-existe:${film.tmdbId}`;

/**
 * The real films of one partida, the same for the same seed. The ones this room already had in
 * front of it wait while there are enough others, so «Otra partida» brings new ones. `usados`
 * names every film set aside, shown or not: a deck takes about half of them.
 */
export const repartoDeSala = (
  films: readonly ApeFilm[],
  seed: number,
  vistos: readonly string[] = [],
): { contenido: ApeContent; usados: string[] } => {
  const ya = new Set(vistos);
  const mezcla = seededShuffle(films, `${seed}:sala`);
  const frescas = mezcla.filter((film) => !ya.has(idDeSala(film)));
  const elegidas = (frescas.length >= APE_RESERVE ? frescas : mezcla).slice(
    0,
    APE_RESERVE,
  );
  return { contenido: { films: elegidas }, usados: elegidas.map(idDeSala) };
};

export const aPocoExisteSala = {
  id: "a-poco-existe",
  nombre: "¿A poco existe?",
  linea: "¿Existe de verdad, o la inventó alguien de aquí?",
  minimo: 3,
  maximo: 8,
  /** `now` no se usa: la partida abre en las reglas, sin reloj, hasta que alguien toca «Empezar». */
  start: (
    seats: readonly ApeButaca[],
    seed: number | string,
    content: ApeContent,
    _now?: number,
    timing?: Partial<ApeTiming>,
  ): ApeState =>
    start(
      seats.map((butaca) => ({
        id: butaca.id,
        name: butaca.nombre,
        critter: butaca.critter,
        seat: butaca.seat,
      })),
      String(seed),
      content,
      timing,
    ),
  apply: (state: ApeState, seatId: string, action: ApeAction, now: number) =>
    apply(state, seatId, action, now),
  advance,
  skip,
  view: (state: ApeState, viewer: ApeMirada): ApeVista => {
    if (viewer.tipo === "pantalla") {
      const vista = view(state, { kind: "screen" });
      return { ...vista, ...deSala(vista) };
    }
    const vista = view(state, { kind: "seat", seatId: viewer.id });
    return vista ? { ...vista, ...deSala(vista) } : null;
  },
} as const;
