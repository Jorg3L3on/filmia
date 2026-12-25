import { addDays } from "@/lib/cine-core";
import type { Juego, Portada } from "@/lib/juegos/core";
import { QUINIELA_SEASON_DATES, type QuinielaSeasonDates } from "@/lib/quinielas/seasons";

/**
 * The portada of Extras (FIL-104): the dailies on top, then Ver juntos with what is in season, and two
 * compact lists. This only sorts the cartel into those places; the page computes each game's state
 * and nothing here decides what a game is.
 */

/** «A tu ritmo»: what one plays alone, with no hurry. */
const RITMO_IDS: readonly string[] = ["tanda", "bingo", "muro"];
/** «Con tu gente», in this order; a game nobody placed goes last here. */
const GENTE_IDS: readonly string[] = ["duelos", "grupo", "asi-le-pusieron", "a-poco-existe", "estrenos", "liga"];

/** A game in a list. One still to come keeps its place from the start, so nothing moves the day it opens. */
export type JuegoEnLista = { juego: Juego; pronto: boolean };

export type PortadaListas = {
  /** Today's dailies, in cartel order. */
  diarias: Juego[];
  ritmo: JuegoEnLista[];
  gente: JuegoEnLista[];
  /** Next to Ver juntos while its window is open. Out of season it is not on the portada. */
  seasonal: Juego | null;
};

export const portadaListas = (portada: Portada, dailyIds: readonly string[]): PortadaListas => {
  const byId = new Map(portada.playable.map((juego) => [juego.id, juego]));
  const diarias = dailyIds.flatMap((id) => byId.get(id) ?? []);
  const rows: JuegoEnLista[] = [
    ...portada.playable.filter((juego) => !dailyIds.includes(juego.id)).map((juego) => ({ juego, pronto: false })),
    ...portada.soon.filter((juego) => juego.status !== "seasonal").map((juego) => ({ juego, pronto: true })),
  ];
  const place = (ids: readonly string[], id: string) => (ids.includes(id) ? ids.indexOf(id) : ids.length);
  const sorted = (ids: readonly string[], list: JuegoEnLista[]) => list.sort((a, b) => place(ids, a.juego.id) - place(ids, b.juego.id));
  // A daily not launched yet waits with the ones played alone.
  const alone = (juego: Juego) => RITMO_IDS.includes(juego.id) || dailyIds.includes(juego.id);
  return {
    diarias,
    ritmo: sorted(RITMO_IDS, rows.filter(({ juego }) => alone(juego))),
    gente: sorted(GENTE_IDS, rows.filter(({ juego }) => !alone(juego))),
    seasonal: portada.seasonal,
  };
};

export type Temporada = { id: string; ceremonyOn: string; year: number; daysLeft: number };

/** The ceremony in season on `today` and how many days are left (negative once it happened). */
export const temporadaDe = (today: string, seasons: readonly QuinielaSeasonDates[] = QUINIELA_SEASON_DATES): Temporada | null => {
  const season = seasons.find((dates) => dates.nominationsOn <= today && today <= addDays(dates.ceremonyOn, 7));
  if (!season) return null;
  const daysLeft = Math.round((Date.parse(`${season.ceremonyOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return { id: season.id, ceremonyOn: season.ceremonyOn, year: Number(season.ceremonyOn.slice(0, 4)), daysLeft };
};
