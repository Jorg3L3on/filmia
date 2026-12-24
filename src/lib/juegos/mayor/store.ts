import { createId } from "@paralleldrive/cuid2";
import { and, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { circleOf } from "@/lib/juegos/circle";
import { catalog, db } from "@/db";
import { mxToday } from "@/lib/cine-core";
import {
  buildSequence,
  dailyLensOf,
  dayStreak,
  dailySeed,
  filmsFor,
  isMayorTimer,
  MAYOR_DAILY_STEPS,
  MAYOR_FREE_LENGTH,
  MAYOR_ID,
  MAYOR_LENSES,
  MAYOR_MIN_VOTES,
  MAYOR_NEXT_SHOWN_DELAY_MS,
  mayorRevealMs,
  stepClock,
  stepIds,
  stepsOf,
  truthOf,
  type MayorCandidate,
  type MayorGuess,
  type MayorLensId,
  type MayorTimer,
} from "@/lib/juegos/mayor/core";
import {
  bestScore,
  countAccounts,
  createPartida,
  DailyTakenError,
  finishedDailyDays,
  finishPartida,
  getOrCreateRonda,
  loadDayTable,
  partidaSinAbrir,
  readDailyPartida,
  readOpenFreePartida,
  readPartida,
  recordAnswer,
  type DayTableRow,
  type PartidaMode,
  type PartidaRow,
} from "@/lib/juegos/partidas";

/**
 * Mayor o menor on the database (FIL-I52-2/3): free streaks and the daily over the partida engine.
 * The server keeps the sequence and judges every answer; a view sent to the client carries the
 * hidden film's name and poster, never its value, until that step is answered.
 */

const CANDIDATE_COLUMNS = {
  id: catalog.id,
  name: catalog.name,
  posterPath: catalog.posterPath,
  imdbRating: catalog.imdbRating,
  imdbVotes: catalog.imdbVotes,
  year: catalog.year,
  runtimeMinutes: catalog.runtimeMinutes,
  rtScore: catalog.rtScore,
};

const LENS_COLUMN = {
  imdb: catalog.imdbRating,
  year: catalog.year,
  runtime: catalog.runtimeMinutes,
  critica: catalog.rtScore,
} as const;

/** Where the films come from; tests pass their own seeded pool. */
export type MayorSources = { pool: (lens: MayorLensId) => Promise<MayorCandidate[]> };

/** Well-known films with a poster and the lens's number (the lens filters the rest in `isPlayable`). */
export const loadMayorPool = (lens: MayorLensId): Promise<MayorCandidate[]> =>
  db
    .select(CANDIDATE_COLUMNS)
    .from(catalog)
    .where(
      and(
        eq(catalog.kind, "MOVIE"),
        isNotNull(catalog.posterPath),
        gte(catalog.imdbVotes, MAYOR_MIN_VOTES),
        isNotNull(catalog.imdbRating),
        isNotNull(LENS_COLUMN[lens]),
      ),
    );

const defaultSources: MayorSources = { pool: loadMayorPool };

const loadFilms = async (ids: readonly string[]) => {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map<string, MayorCandidate>();
  const rows = await db.select(CANDIDATE_COLUMNS).from(catalog).where(inArray(catalog.id, unique));
  return new Map(rows.map((row) => [row.id, row]));
};

// ---------------------------------------------------------------------------
// Views (what the client gets)
// ---------------------------------------------------------------------------

export type MayorCard = { catalogId: string; name: string; posterPath: string | null };

export type MayorStep = {
  index: number;
  /** The shown film and its value, already formatted. */
  left: MayorCard & { value: string };
  /** The hidden film: never its value. */
  right: MayorCard;
};

export type MayorView = {
  partidaId: string;
  mode: PartidaMode;
  lens: MayorLensId;
  day: string | null;
  /** The step to answer; null once the partida is over. */
  step: MayorStep | null;
  /** One per answer so far, in order. */
  answers: boolean[];
  score: number;
  /** Steps in the partida (10 in the daily; the drawn length in a free streak). */
  total: number;
  finished: boolean;
  /** Best free score in this lens (the free mode's record); 0 before any. */
  best: number;
  /** The play clock of a timed free streak (FIL-I73-4): seconds per pair and what already ran on this one (0 once over, so «Otra vez» keeps the time). */
  timer: { seconds: number; elapsedMs: number } | null;
};

/**
 * `timer` and `shownAt` only exist in a timed free streak: seconds per pair and, per step index,
 * when the server showed that pair (epoch ms). Inside the JSON, so no column was added.
 */
type Content = { sequence: string[]; timer?: number; shownAt?: Record<string, number> };

/** The clock of the step on screen: null when the partida has none (the daily, a reto, «Sin tiempo»). */
const timerOf = (partida: PartidaRow) => {
  const content = partida.content as Content | null;
  const seconds = (partida.mode === "libre" || partida.mode === "reto") && isMayorTimer(content?.timer) ? content.timer : 0;
  return seconds > 0 ? { seconds, shownAt: content?.shownAt ?? {} } : null;
};

const sequenceOf = (partida: PartidaRow) => ((partida.content as Content | null)?.sequence ?? []).filter((id) => typeof id === "string");
const answersOf = (partida: PartidaRow) => (partida.answers as unknown[]).map((answer) => answer === true);
const lensOf = (partida: PartidaRow) => (MAYOR_LENSES[partida.lens as MayorLensId] ? (partida.lens as MayorLensId) : "imdb");

const card = (film: MayorCandidate | undefined, id: string): MayorCard => ({
  catalogId: id,
  name: film?.name ?? "Película",
  posterPath: film?.posterPath ?? null,
});

const viewOf = async (partida: PartidaRow, now = new Date()): Promise<MayorView> => {
  const lens = lensOf(partida);
  const sequence = sequenceOf(partida);
  const answers = answersOf(partida);
  const total = stepsOf(sequence, lens);
  const finished = partida.finishedAt != null || answers.length >= total;
  const ids = finished ? null : stepIds(sequence, lens, answers.length);
  const films = await loadFilms(ids ?? []);
  let step: MayorStep | null = null;
  if (ids) {
    const left = films.get(ids[0]);
    const value = left ? MAYOR_LENSES[lens].leftValue(left) : null;
    step = {
      index: answers.length,
      left: { ...card(left, ids[0]), value: value == null ? "—" : MAYOR_LENSES[lens].format(value) },
      right: card(films.get(ids[1]), ids[1]),
    };
  }
  const clock = timerOf(partida);
  return {
    partidaId: partida.id,
    mode: partida.mode as PartidaMode,
    lens,
    day: partida.day,
    step,
    answers,
    score: partida.score,
    total,
    finished,
    best: await bestScore(partida.userId, MAYOR_ID, "libre", lens),
    timer: clock
      ? {
          seconds: clock.seconds,
          elapsedMs: finished ? 0 : stepClock(clock.seconds, clock.shownAt[String(answers.length)], now.getTime()).elapsedMs,
        }
      : null,
  };
};

// ---------------------------------------------------------------------------
// Free streak (FIL-I52-2)
// ---------------------------------------------------------------------------

/**
 * A new free partida in `lens`; an unfinished one is closed first («Otra vez»). With `timer` seconds
 * (FIL-I73-4) the first pair's clock starts now; 0 plays without one.
 */
export const startFreeMayor = async (
  userId: string,
  lens: MayorLensId,
  now = new Date(),
  sources = defaultSources,
  timer: MayorTimer = 0,
) => {
  const open = await readOpenFreePartida(userId, MAYOR_ID, lens);
  if (open) await finishPartida(open.id, now);
  const sequence = buildSequence({ pool: await sources.pool(lens), lens, seed: createId(), length: MAYOR_FREE_LENGTH });
  if (stepsOf(sequence, lens) < 1) return null;
  const content: Content = timer > 0 ? { sequence, timer, shownAt: { "0": now.getTime() } } : { sequence };
  const partida = await createPartida({ userId, juego: MAYOR_ID, mode: "libre", lens, content, now });
  return viewOf(partida, now);
};

/** The free partida to show: the unfinished one (picked up where it stopped) or a new one. */
export const openFreeMayor = async (userId: string, lens: MayorLensId, now = new Date(), sources = defaultSources) => {
  const open = await readOpenFreePartida(userId, MAYOR_ID, lens);
  return open ? viewOf(open, now) : startFreeMayor(userId, lens, now, sources);
};

/**
 * The unfinished free partida, never a new one: the person chooses the time before a streak starts.
 * A timed one whose time ran out while they were away ends now as a time failure, so closing the
 * tab never gives the time back.
 */
export const readOpenFreeMayor = async (userId: string, lens: MayorLensId, now = new Date()) => {
  const open = await readOpenFreePartida(userId, MAYOR_ID, lens);
  if (!open) return null;
  const clock = timerOf(open);
  if (clock && stepClock(clock.seconds, clock.shownAt[String(answersOf(open).length)], now.getTime()).late) {
    const outcome = await settleTimeout(open, now);
    if (outcome.view) return outcome.view;
  }
  return viewOf(open, now);
};

// ---------------------------------------------------------------------------
// The daily (FIL-I52-3)
// ---------------------------------------------------------------------------

export type DailyOpen = { status: "ok"; view: MayorView } | { status: "unavailable"; day: string; lens: MayorLensId };

class ShortPoolError extends Error {}

/** The day's round, made on the first open of the day. */
const dailyRonda = (day: string, lens: MayorLensId, sources: MayorSources) => {
  const needed = filmsFor(MAYOR_DAILY_STEPS, lens);
  return getOrCreateRonda({
    juego: MAYOR_ID,
    lens,
    day,
    seed: dailySeed(day),
    build: async () => {
      const sequence = buildSequence({ pool: await sources.pool(lens), lens, seed: dailySeed(day), length: needed });
      if (sequence.length < needed) throw new ShortPoolError();
      return { sequence } satisfies Content;
    },
  });
};

/**
 * Today's daily (Mexico City): the round is made on the first open of the day and is the same for
 * every account; the person's partida is made once and never again that day.
 */
export const openDailyMayor = async (userId: string, now = new Date(), sources = defaultSources): Promise<DailyOpen> => {
  const day = mxToday(now);
  const lens = dailyLensOf(day);
  const existing = await readDailyPartida(userId, MAYOR_ID, lens, day);
  if (existing) return { status: "ok", view: await viewOf(existing) };
  let ronda;
  try {
    ronda = await dailyRonda(day, lens, sources);
  } catch (error) {
    if (error instanceof ShortPoolError) return { status: "unavailable", day, lens };
    throw error;
  }
  try {
    const partida = await createPartida({
      userId,
      juego: MAYOR_ID,
      mode: "diaria",
      lens,
      day,
      rondaId: ronda.id,
      content: { sequence: (ronda.content as Content).sequence } satisfies Content,
      now,
    });
    return { status: "ok", view: await viewOf(partida) };
  } catch (error) {
    // Two tabs opening at once: the other one won, show it.
    if (!(error instanceof DailyTakenError)) throw error;
    const partida = await readDailyPartida(userId, MAYOR_ID, lens, day);
    if (!partida) throw error;
    return { status: "ok", view: await viewOf(partida) };
  }
};

/** Today's daily without starting it (FIL-104): the person's partida, or the round as it would open (`partidaId` empty). */
export const peekDailyMayor = async (userId: string, now = new Date(), sources = defaultSources): Promise<MayorView | null> => {
  const day = mxToday(now);
  const lens = dailyLensOf(day);
  const existing = await readDailyPartida(userId, MAYOR_ID, lens, day);
  if (existing) return viewOf(existing);
  try {
    const ronda = await dailyRonda(day, lens, sources);
    return await viewOf(partidaSinAbrir({ userId, juego: MAYOR_ID, lens, day, content: ronda.content }));
  } catch (error) {
    if (error instanceof ShortPoolError) return null;
    throw error;
  }
};

/** The person's daily of `day` if they started it (no new round, no new partida). */
export const readDailyMayor = async (userId: string, day: string) => {
  const partida = await readDailyPartida(userId, MAYOR_ID, dailyLensOf(day), day);
  return partida ? viewOf(partida) : null;
};

// ---------------------------------------------------------------------------
// Answering
// ---------------------------------------------------------------------------

export type MayorAnswerOutcome =
  | {
      ok: true;
      correct: boolean;
      /** The hidden value, revealed now that the step is answered. */
      revealed: string;
      view: MayorView;
      /** The time ran out: the streak ended as a miss, whatever was guessed (FIL-I73-4). */
      timedOut?: true;
    }
  | { ok: false; error: string; view?: MayorView };

/**
 * Ends a timed free streak on the current step as a miss, whatever was guessed: the time ran out
 * (the client said so, or the answer came after the margin). Nothing is revealed about the guess.
 */
const settleTimeout = async (partida: PartidaRow, now: Date): Promise<MayorAnswerOutcome> => {
  const answers = answersOf(partida);
  const lens = lensOf(partida);
  const ids = stepIds(sequenceOf(partida), lens, answers.length);
  const films = await loadFilms(ids ?? []);
  const right = ids ? films.get(ids[1]) : undefined;
  const stored = await recordAnswer({ partida, answer: false, score: answers.filter(Boolean).length, finished: true, now });
  const fresh = (await readPartida(partida.userId, partida.id))!;
  if (!stored) return { ok: false, error: "Esa ya la contestaste.", view: await viewOf(fresh, now) };
  const value = right ? MAYOR_LENSES[lens].rightValue(right) : null;
  return {
    ok: true,
    correct: false,
    revealed: value == null ? "—" : MAYOR_LENSES[lens].format(value),
    view: await viewOf(fresh, now),
    timedOut: true,
  };
};

/**
 * Judges step `index` of a partida. Only the owner, only the current step, only once: a second
 * tap or a retried request gets the current view back and changes nothing. A free streak ends at
 * the first miss; the daily goes on to the tenth. In a timed streak an answer that arrives after
 * the time and the latency margin is not judged: it ends the streak as a time failure.
 */
export const answerMayor = async (
  userId: string,
  partidaId: string,
  index: number,
  guess: MayorGuess,
  now = new Date(),
): Promise<MayorAnswerOutcome> => {
  const partida = await readPartida(userId, partidaId);
  if (!partida || partida.juego !== MAYOR_ID) return { ok: false, error: "No encontramos esa partida." };
  const answers = answersOf(partida);
  if (partida.finishedAt || index !== answers.length) {
    return { ok: false, error: "Esa ya la contestaste.", view: await viewOf(partida, now) };
  }
  const clock = timerOf(partida);
  if (clock && stepClock(clock.seconds, clock.shownAt[String(index)], now.getTime()).late) return settleTimeout(partida, now);
  const lens = lensOf(partida);
  const sequence = sequenceOf(partida);
  const ids = stepIds(sequence, lens, index);
  if (!ids) return { ok: false, error: "Esa partida ya terminó.", view: await viewOf(partida, now) };
  const films = await loadFilms(ids);
  const left = films.get(ids[0]);
  const right = films.get(ids[1]);
  if (!left || !right) return { ok: false, error: "No encontramos esas películas.", view: await viewOf(partida, now) };
  // A film whose number changed into a tie since the round was drawn counts in the person's favour.
  const truth = truthOf(lens, left, right);
  const correct = truth == null || truth === guess;
  const total = stepsOf(sequence, lens);
  const nextCount = answers.length + 1;
  const score = answers.filter(Boolean).length + (correct ? 1 : 0);
  const finished = partida.mode === "diaria" ? nextCount >= total : !correct || nextCount >= total;
  // The next pair's clock starts after the reveal, in the same write as the answer.
  const content = partida.content as Content;
  const wait = MAYOR_NEXT_SHOWN_DELAY_MS + mayorRevealMs(lens, MAYOR_LENSES[lens].leftValue(left), MAYOR_LENSES[lens].rightValue(right));
  const stamped: Content | undefined = clock && !finished ? { ...content, shownAt: { ...clock.shownAt, [String(nextCount)]: now.getTime() + wait } } : undefined;
  const stored = await recordAnswer({ partida, answer: correct, score, finished, content: stamped, now });
  const fresh = (await readPartida(userId, partidaId))!;
  if (!stored) return { ok: false, error: "Esa ya la contestaste.", view: await viewOf(fresh, now) };
  const value = MAYOR_LENSES[lens].rightValue(right);
  return { ok: true, correct, revealed: value == null ? "—" : MAYOR_LENSES[lens].format(value), view: await viewOf(fresh, now) };
};

/**
 * The client says the time of step `index` ran out (FIL-I73-4). The server trusts its own clock:
 * before the time is really up it answers with the view (and how much already ran) and changes
 * nothing; after, the streak ends as a time failure. Only a timed free streak has a clock.
 */
export const timeoutMayor = async (userId: string, partidaId: string, index: number, now = new Date()): Promise<MayorAnswerOutcome> => {
  const partida = await readPartida(userId, partidaId);
  if (!partida || partida.juego !== MAYOR_ID) return { ok: false, error: "No encontramos esa partida." };
  const answers = answersOf(partida);
  if (partida.finishedAt || index !== answers.length) {
    return { ok: false, error: "Esa ya la contestaste.", view: await viewOf(partida, now) };
  }
  const clock = timerOf(partida);
  if (!clock) return { ok: false, error: "Esta partida no tiene reloj.", view: await viewOf(partida, now) };
  if (!stepClock(clock.seconds, clock.shownAt[String(index)], now.getTime()).expired) {
    return { ok: false, error: "Todavía hay tiempo.", view: await viewOf(partida, now) };
  }
  return settleTimeout(partida, now);
};

// ---------------------------------------------------------------------------
// The daily's result (FIL-I52-3)
// ---------------------------------------------------------------------------

export type DailyResult = {
  view: MayorView;
  /** Everyone who opened today's daily, finished first by score; the person's row has `me`. */
  table: Array<DayTableRow & { me: boolean }>;
  /** Days in a row with a finished daily, this one included. */
  streak: number;
  /** Accounts that have not opened today's daily (a count, never names). */
  notYet: number;
  /** The day's films in order with their number, now that every pair is answered. */
  films: Array<{ name: string; posterPath: string | null; value: string }>;
};

/** What the result screen needs once the person's daily is over. Database only. */
export const loadDailyResult = async (userId: string, view: MayorView, now = new Date()): Promise<DailyResult> => {
  const day = view.day ?? mxToday(now);
  const circle = await circleOf(userId);
  const lens = MAYOR_LENSES[view.lens];
  const [rows, days, accounts, partida] = await Promise.all([
    loadDayTable(MAYOR_ID, view.lens, day, circle),
    finishedDailyDays(userId, MAYOR_ID),
    countAccounts(circle),
    view.finished ? readPartida(userId, view.partidaId) : null,
  ]);
  const sequence = partida ? sequenceOf(partida) : [];
  const found = await loadFilms(sequence);
  const text = (value: number | null) => (value == null ? "—" : lens.format(value));
  return {
    view,
    table: rows.map((row) => ({ ...row, me: row.userId === userId })),
    streak: dayStreak(days, mxToday(now)),
    notYet: Math.max(0, accounts - rows.length),
    films: sequence.flatMap((id) => {
      const film = found.get(id);
      if (!film) return [];
      const value = lens.shape === "single" ? `Público ${text(lens.leftValue(film))} · Crítica ${text(lens.rightValue(film))}` : text(lens.rightValue(film));
      return [{ name: film.name, posterPath: film.posterPath, value }];
    }),
  };
};

/** A finished daily of the person, for the shared image: only numbers and squares, never films. */
export const readShareableDaily = async (userId: string, partidaId: string) => {
  const partida = await readPartida(userId, partidaId);
  if (!partida || partida.juego !== MAYOR_ID || partida.mode !== "diaria" || !partida.finishedAt || !partida.day) return null;
  const answers = answersOf(partida);
  return { day: partida.day, lens: lensOf(partida), answers, score: partida.score, total: stepsOf(sequenceOf(partida), lensOf(partida)) };
};

// ---------------------------------------------------------------------------
// Retos (FIL-I53-1/2): the same sequence for two people
// ---------------------------------------------------------------------------

/** The films of a partida, in order: what a reto sends to the other person. */
export const mayorSequenceOf = sequenceOf;

/** A fresh sequence for a reto played before choosing whom it goes to (Revancha). */
export const drawMayorSequence = async (lens: MayorLensId, seed: string, sources = defaultSources) =>
  buildSequence({ pool: await sources.pool(lens), lens, seed, length: MAYOR_FREE_LENGTH });

/** A partida over a given sequence for one side of a reto; it ends at the first miss, like a free streak. */
export const createRetoMayorPartida = async (input: {
  userId: string;
  lens: MayorLensId;
  sequence: string[];
  retoId: string;
  side: "from" | "to";
  /** Seconds per pair (FIL-I73-5): the same for both sides; the first pair's clock starts now. 0 or none plays without one. */
  timer?: number;
  now?: Date;
}) => {
  const now = input.now ?? new Date();
  const timer = isMayorTimer(input.timer) ? input.timer : 0;
  return createPartida({
    userId: input.userId,
    juego: MAYOR_ID,
    mode: "reto",
    lens: input.lens,
    content: {
      sequence: input.sequence,
      retoId: input.retoId,
      side: input.side,
      ...(timer > 0 ? { timer, shownAt: { "0": now.getTime() } } : {}),
    },
    now,
  });
};

/** The client view of any Mayor o menor partida of the person (hidden values stay hidden). */
export const viewMayorPartida = async (userId: string, partidaId: string) => {
  const partida = await readPartida(userId, partidaId);
  return partida && partida.juego === MAYOR_ID ? viewOf(partida) : null;
};
