/**
 * «¿A poco existe?» con la forma que pide la sala (el contrato de `JuegoDeSala`): las mismas
 * funciones puras de `core`, con los nombres de la sala. Aquí no se importa nada de la sala: los
 * tipos van declarados en este archivo y coinciden por forma, no por nombre.
 */
import {
  advance,
  apply,
  skip,
  start,
  view,
  type ApeAction,
  type ApeContent,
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

/** What the room reads from any view: the clock, the organizer's button and whether it is over. */
type DeSala = {
  reloj: { hasta: number; total: number } | null;
  sigue: string | null;
  fin: boolean;
};

export type ApeVistaPantalla = ApeScreenView & DeSala;
export type ApeVistaButaca = ApeSeatView & DeSala;
/** `null`: quien mira no está sentado en esta partida. */
export type ApeVista = ApeVistaPantalla | ApeVistaButaca | null;

const sigue = (vista: ApeScreenView | ApeSeatView): string | null => {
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

const deSala = (vista: ApeScreenView | ApeSeatView): DeSala => ({
  reloj:
    vista.deadline !== null && vista.phaseMs !== null
      ? { hasta: vista.deadline, total: vista.phaseMs }
      : null,
  sigue: sigue(vista),
  fin: vista.phase === "end",
});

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
