import type { Juego } from "@/lib/juegos/core";
import { DIARIAS, diariaNumber, isDiariaId } from "@/lib/juegos/diarias/core";
import { CUADRICULA_ID } from "@/lib/juegos/diarias/cuadricula";
import { peekCuadricula, type CuadriculaView } from "@/lib/juegos/diarias/cuadricula-store";
import { peekDetalle, type DetalleView } from "@/lib/juegos/diarias/detalle-store";
import { peekLinea, type LineaView } from "@/lib/juegos/diarias/linea-store";
import { peekReparto, type RepartoView } from "@/lib/juegos/diarias/reparto-store";
import { dailyNumber, MAYOR_DAILY_PATH, MAYOR_DAILY_STEPS, MAYOR_ID } from "@/lib/juegos/mayor/core";
import { peekDailyMayor, type MayorView } from "@/lib/juegos/mayor/store";
import { loadRondaPosters } from "@/lib/juegos/portada-ahora";

/**
 * Today's dailies as the portada of Extras draws them (FIL-104): how each one stands for this person
 * and what its card shows. Reading never starts a game nor calls TMDB.
 */

export type VistaDiaria =
  | { id: "mayor"; view: MayorView }
  | { id: "detalle"; view: DetalleView }
  | { id: "linea"; view: LineaView }
  | { id: "reparto"; view: RepartoView }
  | { id: "cuadricula"; view: CuadriculaView };

export type DiariaPortada = {
  id: string;
  name: string;
  href: string;
  line: string;
  number: number;
  /** «none»: there are not enough films for a round today, so nothing invites to it (FIL-142). */
  state: "new" | "half" | "played" | "none";
  /** Steps done of the daily, for «A medias, 4 de 8». */
  done: number;
  steps: number;
  score: number;
  total: number;
  /** What the round shows now; null when it could not be read: the card then only offers to play. */
  vista: VistaDiaria | null;
  /** Posters for the small card; never one that answers a daily still open. */
  posters: string[];
};

const readVista = async (id: string, userId: string, now: Date): Promise<VistaDiaria | null> => {
  switch (id) {
    case "mayor": {
      const view = await peekDailyMayor(userId, now);
      return view && { id, view };
    }
    case "detalle": {
      const view = await peekDetalle(userId, now);
      return view && { id, view };
    }
    case "linea": {
      const view = await peekLinea(userId, now);
      return view && { id, view };
    }
    case "reparto": {
      const view = await peekReparto(userId, now);
      return view && { id, view };
    }
    case "cuadricula": {
      const view = await peekCuadricula(userId, now);
      return view && { id, view };
    }
    default:
      return null;
  }
};

/** Moves made and moves in all, in each game's own unit. */
export const avanceDe = (vista: VistaDiaria): { done: number; steps: number } => {
  switch (vista.id) {
    case "mayor":
      return { done: vista.view.answers.length, steps: vista.view.total };
    case "detalle":
      return { done: vista.view.posters.filter((poster) => poster.status === "solved" || poster.status === "failed").length, steps: vista.view.posters.length };
    case "linea":
      return { done: vista.view.marks.length, steps: vista.view.total };
    case "reparto":
      return { done: vista.view.tries, steps: vista.view.maxTries };
    case "cuadricula":
      return { done: vista.view.tries, steps: vista.view.maxTries };
  }
};

/** Whether any move was made: a partida opened and left untouched is still «Nueva». */
const empezada = (vista: VistaDiaria) => (vista.id === "mayor" ? vista.view.answers.length : vista.view.step) > 0;

/** `sinRonda`: the round was asked for and there is none; without it, a missing view only means nobody could read it yet. */
export const estadoDe = (vista: VistaDiaria | null, sinRonda = false): DiariaPortada["state"] => (!vista ? (sinRonda ? "none" : "new") : vista.view.finished ? "played" : empezada(vista) ? "half" : "new");

const postersDe = async (vista: VistaDiaria | null, today: string): Promise<string[]> => {
  if (!vista) return [];
  // A step of «crítica contra público» is one film on both sides: its poster goes once.
  const some = (paths: Array<string | null | undefined>) => [...new Set(paths.filter((path): path is string => !!path))];
  if (vista.view.finished) return vista.id === "cuadricula" ? [] : loadRondaPosters(vista.id, today, true, vista.id === "detalle" || vista.id === "reparto" ? 1 : 2);
  if (vista.id === "mayor") return some([vista.view.step?.left.posterPath, vista.view.step?.right.posterPath]);
  if (vista.id === "linea") return some([vista.view.line[0]?.posterPath, vista.view.card?.posterPath]);
  return [];
};

export const loadDiariaPortada = async (juego: Juego, userId: string, today: string, now: Date): Promise<DiariaPortada> => {
  const leida = await readVista(juego.id, userId, now).catch(() => undefined);
  const vista = leida ?? null;
  const avance = vista ? avanceDe(vista) : { done: 0, steps: 0 };
  return {
    id: juego.id,
    name: juego.name,
    // Straight to the daily: Mayor o menor's own page is the free streak's.
    href: juego.id === MAYOR_ID ? MAYOR_DAILY_PATH : juego.href!,
    line: juego.line,
    number: isDiariaId(juego.id) ? diariaNumber(juego.id, today) : dailyNumber(today),
    // La cuadrícula is only made when someone opens it: before that, no view says nothing.
    state: estadoDe(vista, leida === null && juego.id !== CUADRICULA_ID),
    ...avance,
    score: Math.round(vista?.view.score ?? 0),
    total: isDiariaId(juego.id) ? DIARIAS[juego.id].total : MAYOR_DAILY_STEPS,
    vista,
    posters: await postersDe(vista, today).catch(() => []),
  };
};

/** The ones with a round to play or already played today. */
export const conRonda = (diarias: readonly DiariaPortada[]) =>
  diarias.filter((diaria): diaria is DiariaPortada & { state: "new" | "half" | "played" } => diaria.state !== "none");

/** The cards under the big one: what is left to play first, what is done at the end; cartel order within each. */
export const ordenarDiarias = <T extends { state: DiariaPortada["state"] }>(diarias: readonly T[]): T[] => {
  const place = { half: 0, new: 1, played: 2, none: 3 } as const;
  return [...diarias].sort((a, b) => place[a.state] - place[b.state]);
};

const CUANTAS = ["", "La otra", "Las otras dos", "Las otras tres", "Las otras cuatro"] as const;
/** The heading over those cards: «Las otras cuatro», or «Las diarias» when none is on the big card. */
export const tituloDiarias = (count: number, oneAbove: boolean) => (oneAbove ? (CUANTAS[count] ?? "Las otras") : count === 1 ? "La diaria" : "Las diarias");
