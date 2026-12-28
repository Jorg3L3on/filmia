import { and, eq, isNotNull } from "drizzle-orm";
import { catalog, db, listItems, lists, pickEvents, titles } from "@/db";
import { addDays, mxToday } from "@/lib/cine-core";
import { getNowShowing } from "@/lib/cine";
import { DAILY_JUEGO_IDS, JUEGOS, mxDayStart, portadaOf } from "@/lib/juegos/core";
import { DIARIAS, type DiariaId } from "@/lib/juegos/diarias/core";
import { readDiaria } from "@/lib/juegos/diarias/store";
import { MAYOR_ID } from "@/lib/juegos/mayor/core";
import { readDailyMayor } from "@/lib/juegos/mayor/store";
import { portadaListas } from "@/lib/juegos/portada";
import { juegaAhora, loadAhoraPosters } from "@/lib/juegos/portada-ahora";
import { listLeToca, listTeToca } from "@/lib/juegos/retos/store";
import { epochsOfDay, TANDA_ANSWERED_KIND, tandaDayOf } from "@/lib/juegos/tanda/core";
import { readTanda } from "@/lib/juegos/tanda/store";
import { avisoOf, boletosOf, diariasOf, type Aviso, type Boleto, type DiariaHoy, type Diarias } from "@/lib/inicio/hoy";

/** What Inicio shows about today. `boletos` is null when «Hoy» could not load: only that block shows Reintentar; `diarias` is null when there is none to show. */
export type InicioHoy = { aviso: Aviso | null; boletos: Boleto[] | null; diarias: Diarias | null };

/** Today's dailies as the portada reads them: «played», «half» or «new» for this person. */
const readDiarias = async (userId: string, today: string): Promise<DiariaHoy[]> => {
  const { diarias } = portadaListas(portadaOf(JUEGOS, today), DAILY_JUEGO_IDS);
  return Promise.all(
    diarias.map(async (juego): Promise<DiariaHoy> => {
      const base = { id: juego.id, name: juego.name, href: juego.href! };
      if (juego.id === MAYOR_ID) {
        const mine = await readDailyMayor(userId, today);
        return { ...base, state: mine?.finished ? "played" : mine && mine.answers.length > 0 ? "half" : "new" };
      }
      const mine = await readDiaria(userId, juego.id as DiariaId, today);
      const total = DIARIAS[juego.id as DiariaId]?.total;
      return {
        ...base,
        state: mine?.finishedAt ? "played" : mine ? "half" : "new",
        resultado: mine?.finishedAt && total ? `${Math.round(mine.score)} de ${total}` : undefined,
      };
    }),
  );
};

/** «9 h 12 min» until the dailies change, at midnight in Mexico. */
const cierranEn = (now: Date) => {
  const minutes = Math.max(1, Math.ceil((mxDayStart(addDays(mxToday(now), 1)).getTime() - now.getTime()) / 60_000));
  const hours = Math.floor(minutes / 60);
  return hours === 0 ? `${minutes} min` : minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`;
};

/** Whether the account ever answered a card of a tanda, and whether it has a top of that year: what «Para empezar» asks. */
export const loadEmpezar = async (userId: string, year: number) => {
  const [answered, top, seen] = await Promise.all([
    db.select({ id: pickEvents.id }).from(pickEvents).where(and(eq(pickEvents.userId, userId), eq(pickEvents.kind, TANDA_ANSWERED_KIND))).limit(1),
    db
      .select({ id: listItems.catalogId })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .where(and(eq(lists.userId, userId), eq(lists.kind, "YEAR_TOP"), eq(lists.year, year)))
      .limit(1),
    // «Lo mejor del año» of the Bienvenida marks films as seen: that is this step, done (FIL-144).
    db
      .select({ id: titles.id })
      .from(titles)
      .innerJoin(catalog, eq(catalog.id, titles.catalogId))
      .where(and(eq(titles.userId, userId), isNotNull(titles.watchedAt), eq(catalog.year, year), eq(catalog.kind, "MOVIE")))
      .limit(1),
  ]);
  return { tandaEver: answered.length > 0, hasTop: top.length > 0, marked: seen.length > 0 };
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
  // The round actually dealt (FIL-88): after «Otra tanda» the cards are another round's eras.
  const epoch = epochsOfDay(tandaDayOf(now), tanda?.round ?? 1).main;
  const aviso = avisoOf({
    teToca,
    espera,
    // «La tanda de hoy» invites to the day's first round; after «Otra tanda» it is not new any more (FIL-88).
    tanda: tanda && tanda.round <= 1
      ? {
          answered: tanda.cards.filter((card) => card.answer).length,
          total: tanda.cards.length,
          epoch,
          posters: tanda.cards.flatMap((card) => (card.posterPath ? [card.posterPath] : [])),
        }
      : null,
    now,
  });
  // The dailies stand on their own: a tanda that fails does not hide them.
  const diarias = await readDiarias(userId, today).catch(() => null);
  const fichas = diarias ? diariasOf(diarias, cierranEn(now)) : null;
  if (!tanda || !diarias) return { aviso, boletos: null, diarias: fichas };
  try {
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
    return { aviso, boletos, diarias: fichas };
  } catch {
    return { aviso, boletos: null, diarias: fichas };
  }
};
