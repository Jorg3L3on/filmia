import { mxToday } from "@/lib/cine-core";
import { getNowShowing } from "@/lib/cine";
import { DAILY_JUEGO_IDS, JUEGOS, portadaOf } from "@/lib/juegos/core";
import type { DiariaId } from "@/lib/juegos/diarias/core";
import { readDiaria } from "@/lib/juegos/diarias/store";
import { MAYOR_ID } from "@/lib/juegos/mayor/core";
import { readDailyMayor } from "@/lib/juegos/mayor/store";
import { portadaListas } from "@/lib/juegos/portada";
import { juegaAhora, loadAhoraPosters, type AhoraDiaria } from "@/lib/juegos/portada-ahora";
import { listLeToca, listTeToca } from "@/lib/juegos/retos/store";
import { epochsOfDay, tandaDayOf } from "@/lib/juegos/tanda/core";
import { readTanda } from "@/lib/juegos/tanda/store";
import { avisoOf, boletosOf, type Aviso, type Boleto } from "@/lib/inicio/hoy";

/** What Inicio shows about today. `boletos` is null when «Hoy» could not load: only that block shows Reintentar. */
export type InicioHoy = { aviso: Aviso | null; boletos: Boleto[] | null };

/** Today's dailies as the portada reads them: «played», «half» or «new» for this person. */
const readDiarias = async (userId: string, today: string): Promise<AhoraDiaria[]> => {
  const { diarias } = portadaListas(portadaOf(JUEGOS, today), DAILY_JUEGO_IDS);
  return Promise.all(
    diarias.map(async (juego): Promise<AhoraDiaria> => {
      const base = { id: juego.id, name: juego.name, href: juego.href! };
      if (juego.id === MAYOR_ID) {
        const mine = await readDailyMayor(userId, today);
        return { ...base, state: mine?.finished ? "played" : mine && mine.answers.length > 0 ? "half" : "new" };
      }
      const mine = await readDiaria(userId, juego.id as DiariaId, today);
      return { ...base, state: mine?.finishedAt ? "played" : mine ? "half" : "new" };
    }),
  );
};

/** Today's premiere in Mexican theatres: the one with the most pull when several open the same day. */
const readEstreno = async (today: string) => {
  const films = await getNowShowing(8);
  const film = films.filter((item) => item.mxReleaseDate === today).sort((a, b) => b.popularity - a.popularity)[0];
  return film ? { tmdbId: film.tmdbId, name: film.name, posterPath: film.posterPath } : null;
};

/** The notice and the «Hoy» tickets. A failure of the tickets never takes the notice or the page down. */
export const loadInicioHoy = async (userId: string, now = new Date()): Promise<InicioHoy> => {
  const today = mxToday(now);
  const [teToca, espera, tanda] = await Promise.all([
    listTeToca(userId, now).catch(() => []),
    listLeToca(userId, now).catch(() => []),
    readTanda(userId, now).then((state) => state, () => null),
  ]);
  const epoch = epochsOfDay(tandaDayOf(now)).main;
  const aviso = avisoOf({
    teToca,
    espera,
    tanda: tanda
      ? {
          answered: tanda.cards.filter((card) => card.answer).length,
          total: tanda.cards.length,
          epoch,
          posters: tanda.cards.flatMap((card) => (card.posterPath ? [card.posterPath] : [])),
        }
      : null,
    now,
  });
  if (!tanda) return { aviso, boletos: null };
  try {
    const diarias = await readDiarias(userId, today);
    const ahora = juegaAhora({ teToca: [], diarias, everPlayed: true });
    // The one still to play; once the day is closed, the first one stays as «Hecha».
    const pending = ahora.kind === "diaria" ? diarias.find((diaria) => diaria.id === ahora.diaria.id)! : (diarias[0] ?? null);
    const [posters, estreno] = await Promise.all([
      pending ? loadAhoraPosters({ kind: "diaria", diaria: pending }, today).catch(() => [] as string[]) : [],
      readEstreno(today).catch(() => null),
    ]);
    const boletos = boletosOf({
      tanda: {
        answered: tanda.cards.filter((card) => card.answer).length,
        total: tanda.cards.length,
        posters: tanda.cards.flatMap((card) => (card.posterPath ? [card.posterPath] : [])),
        epoch,
      },
      diaria: pending ? { ...pending, posters } : null,
      estreno,
    });
    return { aviso, boletos };
  } catch {
    return { aviso, boletos: null };
  }
};
