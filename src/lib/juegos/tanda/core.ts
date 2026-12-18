import { addDays, mxToday } from "@/lib/cine-core";

/**
 * La tanda (FIL-I50-3, daily since FIL-I80): five films a day per person, answered with four
 * stamps. Pure: the day's epoch, the 3 / 1 / 1 mix, what an answer writes and how events encode it.
 */

export const TANDA_SIZE = 5;
/** «Las que todos vimos», «afín a lo tuyo», «sorpresa» (the comodín). */
export const TANDA_MIX = { popular: 3, afin: 1, comodin: 1 } as const;
/** Positions of the afín (a) and the comodín (c) in the deck, so they never bunch up at the end. */
const SLOT_ORDER = ["p", "a", "p", "c", "p"] as const;
export type TandaSlot = "p" | "a" | "c";

/** Seen by enough people that «¿la viste?» makes sense. */
export const TANDA_MIN_VOTES = 1500;

export type Epoch = { from: number; to: number };

/** The epoch rotates with the day; the comodín comes from the epoch half a turn away. */
export const TANDA_EPOCHS: readonly Epoch[] = [
  { from: 2001, to: 2015 },
  { from: 1985, to: 1999 },
  { from: 2010, to: 2019 },
  { from: 1995, to: 2005 },
  { from: 2014, to: 2024 },
  { from: 1975, to: 1994 },
];

export const epochLabel = (epoch: Epoch) => `${epoch.from}–${epoch.to}`;

/** Today's tanda key: the Mexico City day, `YYYY-MM-DD` (FIL-I80). */
export const tandaDayOf = (now: Date) => mxToday(now);

/** Monday (`YYYY-MM-DD`) of the week a `YYYY-MM-DD` day falls in. */
export const mondayOf = (day: string) => {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
};

/** The seven days (`YYYY-MM-DD`) of the week that starts on `monday`. */
export const daysOfWeek = (monday: string) => Array.from({ length: 7 }, (_, index) => addDays(monday, index));

/** Days since 2026-01-05: the rotation index of a `YYYY-MM-DD` day. */
export const dayIndex = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.UTC(2026, 0, 5)) / 86_400_000);

/** Weeks since 2026-01-05 (a Monday): the rotation index of a `YYYY-MM-DD` Monday. */
export const weekIndex = (weekKey: string) =>
  Math.floor((Date.parse(`${weekKey}T00:00:00Z`) - Date.UTC(2026, 0, 5)) / (7 * 86_400_000));

const mod = (value: number, size: number) => ((value % size) + size) % size;

const epochsAt = (index: number) => ({
  main: TANDA_EPOCHS[mod(index, TANDA_EPOCHS.length)]!,
  wild: TANDA_EPOCHS[mod(index + Math.floor(TANDA_EPOCHS.length / 2), TANDA_EPOCHS.length)]!,
});

/** The epochs of a round of the weekly tanda (before FIL-I80): kept for the weekly push. */
export const epochsOfWeek = (weekKey: string, round = 1) => epochsAt(weekIndex(weekKey) + Math.max(0, round - 1));

/** The epochs of a round: the day's first, then one step further for every «Otra tanda». */
export const epochsOfDay = (day: string, round = 1) => epochsAt(dayIndex(day) + Math.max(0, round - 1));

/** Tomorrow's epoch, for the Corte's «Mañana: …» (FIL-I80-2). */
export const epochOfTomorrow = (day: string) => epochsOfDay(addDays(day, 1)).main;

export type TandaCandidate = { tmdbId: number; voteCount: number; genreIds?: readonly number[] };

/**
 * The five: 3 popular of the epoch (most voted first), 1 afín to the person's seeds and 1
 * comodín from another epoch and, when possible, a genre the person has not touched. Without
 * seeds (or afines left) the gaps take more popular ones. Never a film in `exclude`, never twice.
 */
export const pickTanda = <T extends TandaCandidate>(input: {
  popular: readonly T[];
  /** Other epochs' films: only for the places the epoch's own could not fill (FIL-80). */
  spare?: readonly T[];
  afines: readonly T[];
  comodines: readonly T[];
  exclude: ReadonlySet<number>;
  /** Genres the person already watches: comodines prefer others. */
  knownGenres?: ReadonlySet<number>;
}): Array<T & { slot: TandaSlot }> => {
  const taken = new Set(input.exclude);
  const byVotes = (list: readonly T[]) => [...list].sort((a, b) => b.voteCount - a.voteCount);
  const take = (list: readonly T[], count: number) => {
    const out: T[] = [];
    for (const item of list) {
      if (out.length >= count) break;
      if (taken.has(item.tmdbId)) continue;
      taken.add(item.tmdbId);
      out.push(item);
    }
    return out;
  };
  const known = input.knownGenres ?? new Set<number>();
  const fresh = (item: T) => !(item.genreIds ?? []).some((genre) => known.has(genre));
  const comodinPool = [...byVotes(input.comodines).filter(fresh), ...byVotes(input.comodines).filter((item) => !fresh(item))];

  // Afines and comodines first (they are scarcer), then popular fills everything else.
  const afines = take(byVotes(input.afines), TANDA_MIX.afin);
  const comodines = take(comodinPool, TANDA_MIX.comodin);
  const popularNeeded = TANDA_SIZE - afines.length - comodines.length;
  const own = take(byVotes(input.popular), popularNeeded);
  const popular = [...own, ...take(byVotes(input.spare ?? []), popularNeeded - own.length)];

  const queues: Record<TandaSlot, T[]> = { p: [...popular], a: [...afines], c: [...comodines] };
  const out: Array<T & { slot: TandaSlot }> = [];
  for (const wanted of SLOT_ORDER) {
    // A missing afín or comodín gives its place to the next popular one (and the other way round).
    const order: TandaSlot[] = [wanted, "p", "a", "c"];
    const slot = order.find((candidate) => queues[candidate].length > 0);
    if (slot) {
      out.push({ ...queues[slot].shift()!, slot });
    }
  }
  return out;
};

// ---------------------------------------------------------------------------
// Answers
// ---------------------------------------------------------------------------

/** Right · left · down · up on the card; «quiero» is «no la vi» + Quiero ver. */
export const TANDA_ANSWERS = ["liked", "no", "meh", "loved", "want"] as const;
export type TandaAnswer = (typeof TANDA_ANSWERS)[number];

export const isTandaAnswer = (value: unknown): value is TandaAnswer => TANDA_ANSWERS.includes(value as TandaAnswer);

/** A seen answer: it writes a watched title, undated (FIL-I50-1). */
export const isSeenAnswer = (answer: TandaAnswer) => answer === "liked" || answer === "meh" || answer === "loved";

/**
 * `Title.impliedRating` per seen answer. The engine centres implied ratings on 7 and clamps the
 * weight at ±1.5 (`tonight/profile.ts`): 10 is the strongest «me encantó» it reads, and an anchor.
 */
export const TANDA_RATING: Record<"liked" | "meh" | "loved", number> = { liked: 8, meh: 4, loved: 10 };

export const TANDA_ANSWER_LABEL: Record<TandaAnswer, string> = {
  liked: "Me gustó",
  no: "No la vi",
  meh: "No tanto",
  loved: "Me encantó",
  want: "Quiero verla",
};

export const TANDA_DEALT_KIND = "tanda_dealt";
export const TANDA_ANSWERED_KIND = "tanda_answered";

/**
 * The lens key of a day's tanda (FIL-I80): `d:<YYYY-MM-DD>`. The weekly tandas stored before it
 * start with the bare Monday, so a Monday's daily tanda never reads that week's old ten.
 */
export const tandaDayKey = (day: string) => `d:${day}`;
/** `LIKE` pattern of every event of one day's tanda. */
export const tandaDayPattern = (day: string) => `${tandaDayKey(day)}|%`;

/**
 * `tanda_dealt` lens: `d:<day>|<slot>` for the day's first round, `d:<day>|<slot>|<round>` for each
 * «Otra tanda» after it (FIL-I50-7). An answer belongs to the round its card was dealt in.
 */
export const dealtLens = (day: string, slot: TandaSlot, round = 1) =>
  round <= 1 ? `${tandaDayKey(day)}|${slot}` : `${tandaDayKey(day)}|${slot}|${round}`;
/** `tanda_answered` lens: `d:<day>|<answer>|<new|old>`, «new» when the answer created the title. */
export const answeredLens = (day: string, answer: TandaAnswer, createdTitle: boolean) =>
  `${tandaDayKey(day)}|${answer}|${createdTitle ? "new" : "old"}`;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reads both lens shapes: the daily `d:<day>|…` and the weekly `<monday>|…` stored before FIL-I80
 * (its `day` is null). `week` is always the Monday, so weekly counts read both.
 */
export const parseTandaLens = (lens: string | null) => {
  const [key, second, third] = (lens ?? "").split("|");
  const daily = key?.startsWith("d:") ? key.slice(2) : null;
  const day = daily && DAY_RE.test(daily) ? daily : null;
  const slot = (second === "p" || second === "a" || second === "c" ? second : null) as TandaSlot | null;
  const round = slot && third && /^\d+$/.test(third) ? Number(third) : 1;
  return {
    week: day ? mondayOf(day) : daily != null ? "" : (key ?? ""),
    day,
    slot,
    round,
    answer: isTandaAnswer(second) ? second : null,
    createdTitle: third === "new",
  };
};

/**
 * The days of the week starting `monday` on which the person answered at least one card of that
 * day's tanda, oldest first (the Corte's seven boxes, FIL-I80-2). Weekly tandas count no day.
 */
export const playedDaysOfWeek = (answeredLenses: readonly (string | null)[], monday: string) => {
  const week = new Set(daysOfWeek(monday));
  const played = new Set<string>();
  for (const lens of answeredLenses) {
    const { day, answer } = parseTandaLens(lens);
    if (day && answer && week.has(day)) played.add(day);
  }
  return [...played].sort();
};

/** Corte's headline: «Viste 3 de 5», «Ninguna esta vez». */
export const corteHeadline = (seen: number, total = TANDA_SIZE) =>
  seen === 0 ? "Ninguna esta vez" : `Viste ${seen} de ${total}`;
