import type { Juego, Portada } from "@/lib/juegos/core";

/**
 * The redesigned portada of Extras (FIL-IDEA37): one big «Juega ahora» card on top, three compact
 * lists below and one line at the end. This only sorts the cartel into those places; the page
 * computes each game's state and nothing here decides what a game is.
 */

/** Games played week by week rather than daily or with a group. */
const SEMANA_IDS: readonly string[] = ["tanda", "duelos"];

export type PortadaListas = {
  /** «Las diarias», in cartel order. */
  diarias: Juego[];
  /** «Esta semana»: La tanda and the duelos. */
  semana: Juego[];
  /** «Con tu grupo»: everything else that is playable. */
  grupo: Juego[];
  /** The closing line: Temporada and Próximamente. */
  linea: { seasonal: Juego | null; soon: Juego[] };
};

export const portadaListas = (portada: Portada, dailyIds: readonly string[]): PortadaListas => {
  const byId = new Map(portada.playable.map((juego) => [juego.id, juego]));
  const diarias = dailyIds.flatMap((id) => byId.get(id) ?? []);
  const others = portada.playable.filter((juego) => !dailyIds.includes(juego.id));
  const semana = others.filter((juego) => SEMANA_IDS.includes(juego.id));
  const grupo = others.filter((juego) => !SEMANA_IDS.includes(juego.id));
  const soon = [...portada.soon].sort((a, b) => (a.launchedOn ?? "9999").localeCompare(b.launchedOn ?? "9999"));
  return { diarias, semana, grupo, linea: { seasonal: portada.seasonal, soon } };
};
