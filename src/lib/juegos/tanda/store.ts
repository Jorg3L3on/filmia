import { createId } from "@paralleldrive/cuid2";
import { and, desc, eq, gte, inArray, isNotNull, isNull, like } from "drizzle-orm";
import { catalog, db, listItems, lists, pickEvents, titles, type CatalogRow } from "@/db";
import { upsertTitleFromTmdbForUser } from "@/lib/add-title-from-tmdb";
import { findOrCreateCatalog } from "@/lib/catalog";
import { scheduleCatalogEnrichment } from "@/lib/catalog-enrich";
import { catalogIdOfTitle } from "@/lib/list-items";
import { WATCHLIST_SLUG } from "@/lib/lists";
import { parseThreadPeople } from "@/lib/people/core";
import { loadLibraryContext, loadWatchedFilms } from "@/lib/people/store";
import { discoverTmdb, getTmdbRelated, isTmdbConfigured, type TmdbDiscoverResult } from "@/lib/tmdb";
import { mxDayStart } from "@/lib/juegos/core";
import {
  answeredLens,
  dealtLens,
  epochLabel,
  epochOfTomorrow,
  epochsOfDay,
  isSeenAnswer,
  mondayOf,
  parseTandaLens,
  pickTanda,
  playedDaysOfWeek,
  TANDA_ANSWERED_KIND,
  TANDA_DEALT_KIND,
  TANDA_EPOCHS,
  TANDA_MIN_VOTES,
  TANDA_RATING,
  TANDA_SIZE,
  tandaDayOf,
  tandaDayPattern,
  type Epoch,
  type TandaAnswer,
  type TandaSlot,
} from "@/lib/juegos/tanda/core";
import { scheduleTonightRecompute } from "@/lib/tonight-store";

/**
 * La tanda (FIL-I50-3, daily since FIL-I80) on the database. The day's five are dealt once
 * (`tanda_dealt` events, one per card, in order) and read back on every visit; each answer is a
 * `tanda_answered` event. TMDB is only called the first time a person opens the day's tanda,
 * within a fixed budget. A new day starts clean: what was left unanswered yesterday stays there.
 */

/** Afines come from the person's best seeds, one TMDB page each. */
const AFIN_SEEDS = 2;

export type TandaCard = {
  catalogId: string;
  tmdbId: number;
  name: string;
  year: number | null;
  posterPath: string | null;
  director: string | null;
  slot: TandaSlot;
  answer: TandaAnswer | null;
};

export type TandaState = {
  /** The Mexico City day (`YYYY-MM-DD`) the tanda belongs to (FIL-I80). */
  day: string;
  /** Monday of that day's week. */
  week: string;
  /** 1 for the day's tanda, then one more for every «Otra tanda» (FIL-I50-7). */
  round: number;
  epoch: string;
  /** The current round's five. */
  cards: TandaCard[];
  /** TMDB could not be asked: the empty screen says «try later», not «nothing new» (FIL-80). */
  unavailable?: boolean;
};

const dayEvents = (userId: string, day: string) =>
  db.query.pickEvents.findMany({
    where: and(
      eq(pickEvents.userId, userId),
      inArray(pickEvents.kind, [TANDA_DEALT_KIND, TANDA_ANSWERED_KIND]),
      like(pickEvents.lens, tandaDayPattern(day)),
    ),
    columns: { id: true, kind: true, lens: true, catalogId: true, titleId: true, createdAt: true },
    orderBy: [pickEvents.createdAt],
  });

const toCard = (film: CatalogRow, slot: TandaSlot, answer: TandaAnswer | null): TandaCard => ({
  catalogId: film.id,
  tmdbId: film.tmdbId,
  name: film.name,
  year: film.year,
  posterPath: film.posterPath,
  director: parseThreadPeople(film.tmdbPeople).find((person) => person.role === "director")?.name ?? null,
  slot,
  answer,
});

const stateOf = async (day: string, events: Awaited<ReturnType<typeof dayEvents>>): Promise<TandaState> => {
  const allDealt = events.filter((event) => event.kind === TANDA_DEALT_KIND && event.catalogId);
  const round = allDealt.reduce((max, event) => Math.max(max, parseTandaLens(event.lens).round), 1);
  const dealt = allDealt.filter((event) => parseTandaLens(event.lens).round === round);
  const answers = new Map<string, TandaAnswer>();
  for (const event of events) {
    const { answer } = parseTandaLens(event.lens);
    if (event.kind === TANDA_ANSWERED_KIND && event.catalogId && answer) answers.set(event.catalogId, answer);
  }
  const films = dealt.length
    ? await db.query.catalog.findMany({ where: inArray(catalog.id, dealt.map((event) => event.catalogId!)) })
    : [];
  const byId = new Map(films.map((film) => [film.id, film]));
  return {
    day,
    week: mondayOf(day),
    round,
    epoch: epochLabel(epochsOfDay(day, round).main),
    cards: dealt.flatMap((event) => {
      const film = byId.get(event.catalogId!);
      return film ? [toCard(film, parseTandaLens(event.lens).slot ?? "p", answers.get(film.id) ?? null)] : [];
    }),
  };
};

/** Today's tanda without dealing (Hoy's block, the portada): no TMDB. */
export const readTanda = async (userId: string, now = new Date()) => {
  const day = tandaDayOf(now);
  return stateOf(day, await dayEvents(userId, day));
};

/** Tomorrow's epoch label, «1985–1999», for the Corte (FIL-I80-2). */
export const tandaTomorrowEpoch = (now = new Date()) => epochLabel(epochOfTomorrow(tandaDayOf(now)));

/**
 * The days (`YYYY-MM-DD`) of this Mexico City week on which the person answered at least one card,
 * oldest first: the Corte's seven boxes (FIL-I80-2) and the portada (FIL-I80-3). No TMDB.
 */
export const tandaDaysPlayed = async (userId: string, now = new Date()) => {
  const monday = mondayOf(tandaDayOf(now));
  const rows = await db
    .select({ lens: pickEvents.lens })
    .from(pickEvents)
    .where(
      and(
        eq(pickEvents.userId, userId),
        eq(pickEvents.kind, TANDA_ANSWERED_KIND),
        like(pickEvents.lens, "d:%"),
        gte(pickEvents.createdAt, mxDayStart(monday)),
      ),
    );
  return playedDaysOfWeek(
    rows.map((row) => row.lens),
    monday,
  );
};

/** TMDB films in the library, or already asked in a game or in ¿Las viste?: never dealt again. */
const excludedTmdbIds = async (userId: string) => {
  const [owned, asked] = await Promise.all([
    db
      .select({ tmdbId: catalog.tmdbId })
      .from(titles)
      .innerJoin(catalog, eq(titles.catalogId, catalog.id))
      .where(eq(titles.userId, userId)),
    db
      .select({ tmdbId: catalog.tmdbId })
      .from(pickEvents)
      .innerJoin(catalog, eq(pickEvents.catalogId, catalog.id))
      .where(and(eq(pickEvents.userId, userId), inArray(pickEvents.kind, [TANDA_DEALT_KIND, "viste_answered"]))),
  ]);
  return new Set([...owned, ...asked].map((row) => row.tmdbId));
};

const usable = (year: number) => (film: TmdbDiscoverResult) =>
  film.kind === "MOVIE" && film.voteCount >= TANDA_MIN_VOTES && film.year != null && film.year <= year;

/** Where the candidates come from: TMDB in the app, a stub in tests. */
export type TandaSources = { discover: typeof discoverTmdb; related: typeof getTmdbRelated };
const TMDB_SOURCES: TandaSources = { discover: discoverTmdb, related: getTmdbRelated };

/** Pages of the epoch's most voted asked at first; later pages only when those ran out (FIL-80). */
const FIRST_PAGES = 2;
/** The deepest page asked of one epoch: past it, the next epoch fills the gaps. */
const MAX_PAGE = 12;
/** Extra pages asked per step while the ten are not there. */
const PAGES_PER_STEP = 3;
/** Other epochs tried when the day's runs out, each from its first page. */
const SPARE_EPOCHS = 2;
const TMDB_PAGE_SIZE = 20;

/** TMDB could not be asked (not configured, or every call failed): not the same as «nothing left». */
export class TandaUnavailableError extends Error {
  constructor() {
    super("TMDB unavailable for La tanda");
    this.name = "TandaUnavailableError";
  }
}

/**
 * Deals the day's five and stores them. It starts with 5 TMDB calls; a person whose library and
 * past tandas already hold those films gets deeper pages of the epoch, then the next epochs
 * (FIL-80), so a big library never leaves the day empty. Same page caps as the weekly tanda. Nothing stored when nothing is left;
 * `TandaUnavailableError` when TMDB could not be asked at all.
 */
const dealTanda = async (userId: string, day: string, now: Date, sources: TandaSources | null, round = 1): Promise<void> => {
  if (!sources && !isTmdbConfigured()) {
    throw new TandaUnavailableError();
  }
  const { discover, related } = sources ?? TMDB_SOURCES;
  const { main, wild } = epochsOfDay(day, round);
  const [ctx, exclude] = await Promise.all([loadLibraryContext(userId, now), excludedTmdbIds(userId)]);
  const year = Number(ctx.today.slice(0, 4));
  const ok = usable(year);
  const seeds = ctx.seeds.slice(0, AFIN_SEEDS);

  let calls = 0;
  let failures = 0;
  const ask = async <T,>(call: () => Promise<T[]>): Promise<T[] | null> => {
    calls += 1;
    try {
      return await call();
    } catch {
      failures += 1;
      return null;
    }
  };
  const page = (epoch: Epoch, number: number) =>
    ask(() => discover({ sortBy: "vote_count.desc", yearFrom: epoch.from, yearTo: epoch.to, page: number }));

  const [popularPages, wildPage, afinPages] = await Promise.all([
    Promise.all(Array.from({ length: FIRST_PAGES }, (_, index) => page(main, index + 1))),
    page(wild, 2),
    Promise.all(seeds.map((seed) => ask(() => related(seed.tmdbId, "MOVIE", "recommendations")))),
  ]);
  const popular = popularPages.flatMap((films) => films ?? []).filter(ok);
  const afines = afinPages.flatMap((films) => films ?? []).filter(ok);
  const comodines = (wildPage ?? []).filter(ok);
  const knownGenres = new Set(ctx.seeds.flatMap((seed) => seed.genreIds));
  const spare: TmdbDiscoverResult[] = [];
  const deal = () => pickTanda({ popular, spare, afines, comodines, exclude, knownGenres });

  /** An epoch is spent once a page comes back short, or its least voted fall under the floor. */
  const spent = (films: TmdbDiscoverResult[] | null) =>
    !films || films.length < TMDB_PAGE_SIZE || films.every((film) => film.voteCount < TANDA_MIN_VOTES);

  let picks = deal();
  // Deeper into the day's epoch, a few pages at a time, until the five are there.
  let mainSpent = popularPages.some(spent);
  for (let next = FIRST_PAGES + 1; picks.length < TANDA_SIZE && !mainSpent && next <= MAX_PAGE; next += PAGES_PER_STEP) {
    const numbers = Array.from({ length: Math.min(PAGES_PER_STEP, MAX_PAGE - next + 1) }, (_, index) => next + index);
    const pages = await Promise.all(numbers.map((number) => page(main, number)));
    popular.push(...pages.flatMap((films) => films ?? []).filter(ok));
    mainSpent = pages.some(spent);
    picks = deal();
  }
  // Still short: the next epochs of the rotation lend their most voted.
  const index = TANDA_EPOCHS.indexOf(main);
  for (let step = 1; picks.length < TANDA_SIZE && step <= SPARE_EPOCHS; step += 1) {
    const epoch = TANDA_EPOCHS[(index + step) % TANDA_EPOCHS.length]!;
    const pages = await Promise.all(Array.from({ length: PAGES_PER_STEP }, (_, offset) => page(epoch, offset + 1)));
    spare.push(...pages.flatMap((films) => films ?? []).filter(ok));
    picks = deal();
  }

  if (picks.length === 0) {
    if (failures > 0 && failures === calls) {
      throw new TandaUnavailableError();
    }
    return;
  }
  const rows: Array<{ film: CatalogRow; slot: TandaSlot }> = [];
  for (const pick of picks) {
    const { row, created } = await findOrCreateCatalog({
      tmdbId: pick.tmdbId,
      kind: "MOVIE",
      name: pick.name,
      originalName: pick.originalName,
      year: pick.year,
      posterPath: pick.posterPath,
    });
    if (created) {
      scheduleCatalogEnrichment(row);
    }
    rows.push({ film: row, slot: pick.slot });
  }
  await db.insert(pickEvents).values(
    rows.map(({ film, slot }, index) => ({
      id: createId(),
      userId,
      titleId: null,
      catalogId: film.id,
      kind: TANDA_DEALT_KIND,
      lens: dealtLens(day, slot, round),
      // Keep the order they were dealt in.
      createdAt: new Date(now.getTime() + index),
    })),
  );
};

/** Today's tanda, dealing it on the first visit of the day. The same five on every reopen. */
export const openTanda = async (userId: string, now = new Date(), sources: TandaSources | null = null): Promise<TandaState> => {
  const day = tandaDayOf(now);
  const events = await dayEvents(userId, day);
  if (events.some((event) => event.kind === TANDA_DEALT_KIND)) {
    return stateOf(day, events);
  }
  await dealTanda(userId, day, now, sources);
  return stateOf(day, await dayEvents(userId, day));
};

export type NextTandaOutcome = { ok: true; state: TandaState; exhausted: boolean } | { ok: false; error: string };

/**
 * «Otra tanda» (FIL-I50-7): five more once the current five are answered, as many times as the
 * person wants. Each round moves one epoch on; `exhausted` when TMDB has nothing left to deal.
 */
export const dealNextTanda = async (
  userId: string,
  now = new Date(),
  sources: TandaSources | null = null,
): Promise<NextTandaOutcome> => {
  const day = tandaDayOf(now);
  const current = await stateOf(day, await dayEvents(userId, day));
  if (current.cards.length === 0) {
    return { ok: true, state: await openTanda(userId, now, sources), exhausted: false };
  }
  if (current.cards.some((card) => !card.answer)) {
    return { ok: false, error: "Termina esta tanda primero." };
  }
  await dealTanda(userId, day, now, sources, current.round + 1);
  const state = await stateOf(day, await dayEvents(userId, day));
  return { ok: true, state, exhausted: state.round === current.round };
};

export type TandaOutcome = { ok: true; titleId: string | null } | { ok: false; error: string };

/**
 * One answer to a card of today's tanda. Seen answers write an undated watched title with an
 * implied rating (never stars); «no» writes only the event; «want» saves it in Quiero ver.
 */
export const answerTanda = async (
  userId: string,
  catalogId: string,
  answer: TandaAnswer,
  now = new Date(),
): Promise<TandaOutcome> => {
  const day = tandaDayOf(now);
  const events = await dayEvents(userId, day);
  if (!events.some((event) => event.kind === TANDA_DEALT_KIND && event.catalogId === catalogId)) {
    return { ok: false, error: "Esa carta no es de hoy." };
  }
  if (events.some((event) => event.kind === TANDA_ANSWERED_KIND && event.catalogId === catalogId)) {
    return { ok: false, error: "Ya respondiste esa." };
  }
  const film = await db.query.catalog.findFirst({ where: eq(catalog.id, catalogId) });
  if (!film) {
    return { ok: false, error: "No encontramos esa película." };
  }

  let titleId: string | null = null;
  let created = false;
  if (answer !== "no") {
    const seen = isSeenAnswer(answer);
    const result = await upsertTitleFromTmdbForUser(userId, {
      tmdbId: film.tmdbId,
      kind: film.kind,
      name: film.name,
      originalName: film.originalName,
      year: film.year,
      posterPath: film.posterPath,
      destination: seen ? "watched" : "watchlist",
      undated: seen,
    });
    if (!result.ok) {
      return { ok: false, error: result.error };
    }
    titleId = result.titleId;
    created = result.created;
    if (seen) {
      // The engine's signal, never stars: only when the person has none of their own.
      const rating = TANDA_RATING[answer as keyof typeof TANDA_RATING];
      await db
        .update(titles)
        .set({ impliedRating: rating })
        .where(and(eq(titles.id, titleId), eq(titles.userId, userId), isNull(titles.rating)));
      scheduleTonightRecompute(userId);
    }
  }
  await db.insert(pickEvents).values({
    id: createId(),
    userId,
    titleId,
    catalogId,
    kind: TANDA_ANSWERED_KIND,
    lens: answeredLens(day, answer, created),
    createdAt: now,
  });
  return { ok: true, titleId };
};

/**
 * Deshacer: the day's last answer goes away. A title that answer created is removed too (with
 * its Quiero ver entry); one the person already had keeps everything but the implied rating.
 */
export const undoLastTanda = async (userId: string, now = new Date()): Promise<{ ok: true; catalogId: string } | { ok: false; error: string }> => {
  const day = tandaDayOf(now);
  // Only within the current round: Deshacer never reopens a finished one.
  const { cards } = await readTanda(userId, now);
  const roundIds = cards.map((card) => card.catalogId);
  const last = roundIds.length
    ? await db.query.pickEvents.findFirst({
        where: and(
          eq(pickEvents.userId, userId),
          eq(pickEvents.kind, TANDA_ANSWERED_KIND),
          like(pickEvents.lens, tandaDayPattern(day)),
          inArray(pickEvents.catalogId, roundIds),
        ),
        orderBy: [desc(pickEvents.createdAt)],
        columns: { id: true, lens: true, titleId: true, catalogId: true },
      })
    : undefined;
  if (!last?.catalogId) {
    return { ok: false, error: "No hay nada que deshacer." };
  }
  const { createdTitle } = parseTandaLens(last.lens);
  const dropEvent = db.delete(pickEvents).where(eq(pickEvents.id, last.id));
  if (last.titleId && createdTitle) {
    const watchlist = await db.query.lists.findFirst({
      where: and(eq(lists.userId, userId), eq(lists.slug, WATCHLIST_SLUG)),
      columns: { id: true },
    });
    // Only while it is still what the game wrote: no review, no stars of the person's own.
    const dropTitle = db
      .delete(titles)
      .where(and(eq(titles.id, last.titleId), eq(titles.userId, userId), isNull(titles.review), isNull(titles.rating)));
    if (watchlist) {
      await db.batch([
        dropEvent,
        db
          .delete(listItems)
          .where(and(eq(listItems.listId, watchlist.id), eq(listItems.catalogId, catalogIdOfTitle(last.titleId)))),
        dropTitle,
      ]);
    } else {
      await db.batch([dropEvent, dropTitle]);
    }
  } else {
    await dropEvent;
  }
  if (last.titleId) {
    scheduleTonightRecompute(userId);
  }
  return { ok: true, catalogId: last.catalogId };
};

export type TandaCorte = {
  seen: number;
  total: number;
  /** Watched films in the library now, and how many this tanda added. */
  library: number;
  added: number;
  /** People new to the person's universe through this tanda's films (directors, writers, music). */
  newPeople: string[];
  /** Days of this week with at least one answer, oldest first: the seven boxes (FIL-I80-2). */
  daysPlayed: string[];
};

/** Corte: the score, the library count and who joined the person's universe. */
export const tandaCorte = async (userId: string, now = new Date()): Promise<TandaCorte> => {
  const state = await readTanda(userId, now);
  const seenCards = state.cards.filter((card) => card.answer && isSeenAnswer(card.answer));
  const seenIds = seenCards.map((card) => card.catalogId);
  const [library, films, others, daysPlayed] = await Promise.all([
    db.$count(titles, and(eq(titles.userId, userId), isNotNull(titles.watchedAt))),
    seenIds.length ? db.query.catalog.findMany({ where: inArray(catalog.id, seenIds), columns: { tmdbPeople: true } }) : [],
    loadWatchedFilms(userId, seenIds),
    tandaDaysPlayed(userId, now),
  ]);
  const known = new Set(others.flatMap(({ film }) => parseThreadPeople(film.tmdbPeople).map((person) => person.id)));
  const newPeople: string[] = [];
  for (const film of films) {
    for (const person of parseThreadPeople(film.tmdbPeople)) {
      if (person.role !== "cast" && !known.has(person.id) && !newPeople.includes(person.name)) {
        newPeople.push(person.name);
      }
    }
  }
  return {
    seen: seenCards.length,
    total: state.cards.length || TANDA_SIZE,
    library,
    added: seenCards.length,
    newPeople: newPeople.slice(0, 3),
    daysPlayed,
  };
};
