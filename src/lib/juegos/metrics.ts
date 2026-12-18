import { and, eq, gte, inArray, or, sql } from "drizzle-orm";
import { db, juegoPartidas, juegoPronosticos, juegoRetos, pickEvents, quinielaVotes } from "@/db";
import { addDays } from "@/lib/cine-core";
import {
  DUELOS_ID,
  JUEGOS,
  JUEGOS_OPENED_KIND,
  mxDayStart,
  QUINIELAS_ID,
  TANDA_ID,
  weekKeyOf,
  type Juego,
} from "@/lib/juegos/core";
import { DIARIA_IDS } from "@/lib/juegos/diarias/core";
import { ESTRENOS_ID } from "@/lib/juegos/estrenos/core";
import { MAYOR_ID } from "@/lib/juegos/mayor/core";
import { parseTandaLens, TANDA_ANSWERED_KIND, TANDA_DEALT_KIND } from "@/lib/juegos/tanda/core";

/**
 * `npm run metrics:juegos` (FIL-I50-6): per Mexico City week, visits to Juegos (and through which
 * door of Hoy), tandas started and finished, and how many came back the next week. Aggregates
 * only: user ids are counted, never printed.
 */

export type JuegosEvent = { userId: string; kind: string; lens: string | null; createdAt: Date };

export type JuegosWeek = {
  week: string;
  visits: number;
  viaBoton: number;
  viaBloque: number;
  /** People who answered at least one card of that week's tanda. */
  started: number;
  /** People who answered every card dealt to them that week. */
  finished: number;
  /** Of the people active in Juegos that week, how many were active again the next; null while that week is not over. */
  returned7d: number | null;
};

const ACTIVE_KINDS = new Set([JUEGOS_OPENED_KIND, TANDA_ANSWERED_KIND]);

/** Pure: the report from the events, for the `weeks` Monday keys given (oldest first). */
export const juegosMetrics = (events: readonly JuegosEvent[], weeks: readonly string[], currentWeek: string): JuegosWeek[] => {
  const activeByWeek = new Map<string, Set<string>>();
  for (const event of events) {
    if (!ACTIVE_KINDS.has(event.kind)) continue;
    const week = weekKeyOf(event.createdAt);
    const set = activeByWeek.get(week) ?? new Set<string>();
    set.add(event.userId);
    activeByWeek.set(week, set);
  }
  return weeks.map((week) => {
    const inWeek = events.filter((event) => weekKeyOf(event.createdAt) === week);
    const visits = inWeek.filter((event) => event.kind === JUEGOS_OPENED_KIND);
    const dealt = new Map<string, number>();
    const answered = new Map<string, number>();
    for (const event of events) {
      const lens = parseTandaLens(event.lens);
      if (lens.week !== week) continue;
      if (event.kind === TANDA_DEALT_KIND) dealt.set(event.userId, (dealt.get(event.userId) ?? 0) + 1);
      // One event per answered card (Deshacer deletes its event).
      if (event.kind === TANDA_ANSWERED_KIND) answered.set(event.userId, (answered.get(event.userId) ?? 0) + 1);
    }
    const finished = [...answered.entries()].filter(([userId, count]) => count >= (dealt.get(userId) ?? Infinity)).length;
    const next = addDays(week, 7);
    const active = activeByWeek.get(week) ?? new Set<string>();
    const activeNext = activeByWeek.get(next) ?? new Set<string>();
    return {
      week,
      visits: visits.length,
      viaBoton: visits.filter((event) => event.lens === "boton").length,
      viaBloque: visits.filter((event) => event.lens === "bloque").length,
      started: answered.size,
      finished,
      returned7d: next >= currentWeek ? null : [...active].filter((userId) => activeNext.has(userId)).length,
    };
  });
};

export type PartidaEvent = { userId: string; juego: string; mode: string; answered: number; startedAt: Date; finishedAt: Date | null };

export type PartidasWeek = {
  week: string;
  juego: string;
  /** Dailies finished that week. */
  daily: number;
  /** Free partidas with at least one answer (opening the page alone does not count). */
  free: number;
  /** Distinct people who answered anything that week, in either mode. */
  players: number;
};

/** Pure (FIL-I52-6): partidas per game and Mexico City week (by start), aggregates only. */
export const partidasMetrics = (rows: readonly PartidaEvent[], weeks: readonly string[]): PartidasWeek[] => {
  const juegos = [...new Set(rows.map((row) => row.juego))].sort();
  return juegos.flatMap((juego) =>
    weeks.map((week) => {
      const inWeek = rows.filter((row) => row.juego === juego && row.answered > 0 && weekKeyOf(row.startedAt) === week);
      return {
        week,
        juego,
        daily: inWeek.filter((row) => row.mode === "diaria" && row.finishedAt).length,
        free: inWeek.filter((row) => row.mode === "libre").length,
        players: new Set(inWeek.map((row) => row.userId)).size,
      };
    }),
  );
};

export const loadJuegosMetrics = async (now = new Date(), weekCount = 6) => {
  const current = weekKeyOf(now);
  const weeks = Array.from({ length: weekCount }, (_, index) => addDays(current, -7 * (weekCount - 1 - index)));
  const events = await db
    .select({ userId: pickEvents.userId, kind: pickEvents.kind, lens: pickEvents.lens, createdAt: pickEvents.createdAt })
    .from(pickEvents)
    .where(
      and(
        inArray(pickEvents.kind, [JUEGOS_OPENED_KIND, TANDA_DEALT_KIND, TANDA_ANSWERED_KIND]),
        gte(pickEvents.createdAt, mxDayStart(weeks[0]!)),
      ),
    );
  const partidas = await db
    .select({
      userId: juegoPartidas.userId,
      juego: juegoPartidas.juego,
      mode: juegoPartidas.mode,
      answered: sql<number>`jsonb_array_length(${juegoPartidas.answers})::int`,
      startedAt: juegoPartidas.startedAt,
      finishedAt: juegoPartidas.finishedAt,
    })
    .from(juegoPartidas)
    .where(gte(juegoPartidas.startedAt, mxDayStart(weeks[0]!)));
  return { weeks: juegosMetrics(events, weeks, current), partidas: partidasMetrics(partidas, weeks) };
};

// ── Uso de Extras en /admin (FIL-82) ─────────────────────────────────────

/** One cell of the admin table: partidas and distinct people that week; null = the game keeps no record of its own. */
export type ExtrasUsageCell = { partidas: number; personas: number };

export type ExtrasUsageRow = {
  id: string;
  name: string;
  /** One per week given, oldest first; null when the game keeps no partidas of its own («sin dato», never 0). */
  cells: ExtrasUsageCell[] | null;
  /** Partidas in the last four weeks given: the table's order. */
  recent: number;
};

export type ExtrasUsageInput = {
  /** `JuegoPartida` rows (Mayor o menor and the diarias). */
  partidas: readonly PartidaEvent[];
  /** La tanda's `PickEvent` rows. */
  tanda: readonly JuegosEvent[];
  /** `JuegoReto` rows: counted in the week the sender sent it; the other side counts once they played it. */
  retos: readonly { fromUserId: string; toUserId: string | null; sentAt: Date | null; finishedAt: Date | null }[];
  /** `QuinielaVote` rows: a ballot is one person and ceremony with a vote, in the week of its first vote. */
  votes: readonly { userId: string; ceremonyId: string; createdAt: Date }[];
  /** `JuegoPronostico` rows, in the week they were made. */
  pronosticos: readonly { userId: string; createdAt: Date }[];
};

type Counted = { userId: string; at: Date };

const cellsOf = (counted: readonly Counted[], weeks: readonly string[]) =>
  weeks.map((week) => {
    const inWeek = counted.filter((row) => weekKeyOf(row.at) === week);
    return { partidas: inWeek.length, personas: new Set(inWeek.map((row) => row.userId)).size };
  });

/**
 * Pure (FIL-82): one row per game of the cartel with partidas · personas per Mexico City week.
 * Counts only, never who. A free partida counts once it has an answer, a daily once it is finished.
 */
export const extrasUsage = (
  input: ExtrasUsageInput,
  weeks: readonly string[],
  juegos: readonly Pick<Juego, "id" | "name">[] = JUEGOS,
): ExtrasUsageRow[] => {
  const partidaIds = new Set(input.partidas.map((row) => row.juego));

  const cellsFor = (id: string): ExtrasUsageCell[] | null => {
    if (id === TANDA_ID) {
      // One tanda per person and week: the week its lens names (the Monday, or the daily key's week since FIL-I80), once they answered a card.
      return weeks.map((week) => {
        const people = new Set(
          input.tanda
            .filter((event) => event.kind === TANDA_ANSWERED_KIND && parseTandaLens(event.lens).week === week)
            .map((event) => event.userId),
        );
        return { partidas: people.size, personas: people.size };
      });
    }
    if (id === DUELOS_ID) {
      return weeks.map((week) => {
        const sent = input.retos.filter((reto) => reto.sentAt && weekKeyOf(reto.sentAt) === week);
        const people = new Set(sent.map((reto) => reto.fromUserId));
        for (const reto of input.retos) {
          if (reto.toUserId && reto.finishedAt && weekKeyOf(reto.finishedAt) === week) people.add(reto.toUserId);
        }
        return { partidas: sent.length, personas: people.size };
      });
    }
    if (id === QUINIELAS_ID) {
      const first = new Map<string, Counted>();
      for (const vote of input.votes) {
        const key = `${vote.userId}|${vote.ceremonyId}`;
        const seen = first.get(key);
        if (!seen || vote.createdAt < seen.at) first.set(key, { userId: vote.userId, at: vote.createdAt });
      }
      return cellsOf([...first.values()], weeks);
    }
    if (id === ESTRENOS_ID) return cellsOf(input.pronosticos.map((row) => ({ userId: row.userId, at: row.createdAt })), weeks);
    if (PARTIDA_JUEGO_IDS.has(id) || partidaIds.has(id)) {
      return weeks.map((week) => {
        const played = input.partidas.filter(
          (row) =>
            row.juego === id &&
            row.answered > 0 &&
            (row.mode === "libre" || (row.mode === "diaria" && row.finishedAt != null)) &&
            weekKeyOf(row.startedAt) === week,
        );
        return { partidas: played.length, personas: new Set(played.map((row) => row.userId)).size };
      });
    }
    return null;
  };

  const rows = juegos.map((juego) => {
    const cells = cellsFor(juego.id);
    const recent = (cells ?? []).slice(-4).reduce((sum, cell) => sum + cell.partidas, 0);
    return { id: juego.id, name: juego.name, cells, recent };
  });
  // Most partidas in the last four weeks first; games without a record go last, in cartel order.
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      if ((a.row.cells == null) !== (b.row.cells == null)) return a.row.cells == null ? 1 : -1;
      return b.row.recent - a.row.recent || a.index - b.index;
    })
    .map(({ row }) => row);
};

/** The games whose partidas live in `JuegoPartida`: Mayor o menor and the diarias. */
const PARTIDA_JUEGO_IDS = new Set<string>([MAYOR_ID, ...DIARIA_IDS]);

export const extrasUsageWeeks = (now: Date, weekCount = 6) => {
  const current = weekKeyOf(now);
  return { current, weeks: Array.from({ length: weekCount }, (_, index) => addDays(current, -7 * (weekCount - 1 - index))) };
};

/** /admin «Uso de Extras» (FIL-82): reads only ids and dates, and hands back counts. */
export const loadExtrasUsage = async (now = new Date(), weekCount = 6) => {
  const { current, weeks } = extrasUsageWeeks(now, weekCount);
  const since = mxDayStart(weeks[0]!);
  const [partidas, tanda, retos, votes, pronosticos] = await Promise.all([
    db
      .select({
        userId: juegoPartidas.userId,
        juego: juegoPartidas.juego,
        mode: juegoPartidas.mode,
        answered: sql<number>`jsonb_array_length(${juegoPartidas.answers})::int`,
        startedAt: juegoPartidas.startedAt,
        finishedAt: juegoPartidas.finishedAt,
      })
      .from(juegoPartidas)
      .where(gte(juegoPartidas.startedAt, since)),
    db
      .select({ userId: pickEvents.userId, kind: pickEvents.kind, lens: pickEvents.lens, createdAt: pickEvents.createdAt })
      .from(pickEvents)
      .where(and(eq(pickEvents.kind, TANDA_ANSWERED_KIND), gte(pickEvents.createdAt, mxDayStart(addDays(weeks[0]!, -7))))),
    db
      .select({
        fromUserId: juegoRetos.fromUserId,
        toUserId: juegoRetos.toUserId,
        sentAt: juegoRetos.sentAt,
        finishedAt: juegoRetos.finishedAt,
      })
      .from(juegoRetos)
      .where(or(gte(juegoRetos.sentAt, since), gte(juegoRetos.finishedAt, since))),
    // The first vote of each ballot: a ballot started before the window is not a new one.
    db
      .select({
        userId: quinielaVotes.userId,
        ceremonyId: quinielaVotes.ceremonyId,
        createdAt: sql<Date>`min(${quinielaVotes.createdAt})`.mapWith(quinielaVotes.createdAt),
      })
      .from(quinielaVotes)
      .groupBy(quinielaVotes.userId, quinielaVotes.ceremonyId)
      .having(gte(sql`min(${quinielaVotes.createdAt})`, since)),
    db
      .select({ userId: juegoPronosticos.userId, createdAt: juegoPronosticos.createdAt })
      .from(juegoPronosticos)
      .where(gte(juegoPronosticos.createdAt, since)),
  ]);
  return { weeks, current, rows: extrasUsage({ partidas, tanda, retos, votes, pronosticos }, weeks) };
};
