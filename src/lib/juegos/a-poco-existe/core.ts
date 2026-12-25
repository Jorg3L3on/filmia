import { seededRandom, seededShuffle } from "@/lib/juegos/seed";

/**
 * «¿A poco existe?» (FIL-106): a party game for 3 to 8 people. Each person invents two films; the
 * shared screen then shows one film at a time, the inventions shuffled with real films whose titles
 * sound made up, and everyone votes «Sí existe» or «Puro invento».
 *
 * Pure: no I/O, no clock, no database. The room keeps the state as JSON, calls `apply` from its
 * server actions, `advance` when it polls, and hands out `view` results: a view never carries what
 * its viewer may not know yet (who wrote an invention, whether a film is real, what others voted).
 * The same seed, content and actions always give the same game.
 */

export const APE_GAME_ID = "a-poco-existe" as const;
/** Its door in Extras; the game itself is played in a game room. */
export const APE_PATH = "/extras/a-poco-existe";
export const APE_MIN_SEATS = 3;
export const APE_MAX_SEATS = 8;
/** Films each person is asked to invent. */
export const APE_PER_SEAT = 2;
export const APE_TITLE_MAX = 60;
export const APE_PLOT_MAX = 140;

/** Real films set aside at the start: the most a deck can use. */
export const APE_RESERVE = 12;
/** A deck is never shorter than about this, even when few inventions arrive. */
const MIN_CARDS = 10;
/** Up to four people, both inventions of each come out; with more, one of the two (about ten minutes in all). */
const BOTH_UP_TO = 4;
/** How far the number of real films strays from «half», so nobody can count them out. */
const REAL_DRIFT = [-1, 0, 1, 2] as const;

/** A person at the table. `critter` is their monstruito and `seat` their color, as in the group game. */
export type ApeSeat = {
  id: string;
  name: string;
  critter: number;
  seat: number;
};

/** A real film: the title used in Mexico and a one-line plot in the tone of an invention. */
export type ApeFilm = {
  tmdbId: number;
  title: string;
  plot: string;
  year: number;
};

export type ApeContent = { films: readonly ApeFilm[] };

export type ApeTiming = {
  writeMs: number;
  voteMs: number;
  revealMs: number;
  scoresMs: number;
};

export const APE_TIMING: ApeTiming = {
  writeMs: 180_000,
  voteMs: 30_000,
  revealMs: 12_000,
  scoresMs: 15_000,
};

export type ApePhase = "rules" | "write" | "vote" | "reveal" | "scores" | "end";

export type ApeVote = "exists" | "invented";

export type ApeInvention = { title: string; plot: string };

type CardBase = {
  title: string;
  plot: string;
  /** What each person said; the author of an invention never appears here. */
  votes: Record<string, ApeVote>;
  /** Authors who tapped «hacer como que voto», so the screen cannot give them away. */
  bluffed: string[];
};

export type ApeCard =
  | (CardBase & { kind: "real"; tmdbId: number; year: number })
  | (CardBase & { kind: "invented"; author: string });

/** The whole game, secrets included: it stays on the server. Plain JSON. */
export type ApeState = {
  v: 1;
  game: typeof APE_GAME_ID;
  seed: string;
  seats: ApeSeat[];
  timing: ApeTiming;
  phase: ApePhase;
  /** Epoch ms when the phase ends by itself; null when it waits for a tap. */
  deadline: number | null;
  /** How long the phase lasts in all, for the time bars. */
  phaseMs: number | null;
  reserve: ApeFilm[];
  inventions: Record<string, ApeInvention[]>;
  deck: ApeCard[];
  /** The card on screen. */
  turn: number;
};

export type ApeAction =
  /** Any seat, on the rules: start writing. */
  | { type: "begin" }
  /** Send one invention. Sent is sent: it cannot be edited. */
  | { type: "invent"; title: string; plot: string }
  /** Vote on the card on screen; it can be changed while the vote is open. */
  | { type: "vote"; card: number; vote: ApeVote }
  /** The author of the card on screen pretends to vote. */
  | { type: "bluff"; card: number }
  /** Any seat, on a reveal: go to the next film. `card` is the one revealed, so a late tap skips nothing. */
  | { type: "next"; card: number }
  /** Any seat, on the scoreboard: go to the final. */
  | { type: "finish" };

export type ApeViewer = { kind: "screen" } | { kind: "seat"; seatId: string };

export type ApeCardFace = {
  n: number;
  total: number;
  title: string;
  plot: string;
};

/** A film after its reveal: who said what, and the truth. Seat ids, in seat order. */
export type ApeResult = {
  n: number;
  title: string;
  plot: string;
  exists: string[];
  invented: string[];
  /** Could vote and did not. */
  silent: string[];
} & (
  { real: true; year: number; tmdbId: number } | { real: false; author: string }
);

export type ApeScore = {
  seatId: string;
  /** Right votes. */
  right: number;
  /** People who believed this seat's inventions. */
  fooled: number;
  total: number;
  /** 1 is first; ties share a place. */
  place: number;
};

export type ApeLie = {
  title: string;
  plot: string;
  author: string;
  believed: number;
  voters: number;
};

export type ApeAwards = {
  winners: string[];
  /** Every invention that came out, the most believed first. */
  lies: ApeLie[];
  /** Most right votes; null when nobody got one. */
  nose: { seats: string[]; right: number } | null;
  /** Most people fooled; null when nobody fooled anyone. */
  liar: { seats: string[]; fooled: number } | null;
};

type ViewBase = {
  game: typeof APE_GAME_ID;
  seats: ApeSeat[];
  deadline: number | null;
  phaseMs: number | null;
};

export type ApeScreenView = ViewBase & { viewer: "screen" } & (
    | { phase: "rules" }
    | { phase: "write"; perSeat: number; sent: Record<string, number> }
    | {
        phase: "vote";
        card: ApeCardFace;
        answered: string[];
        previous: ApeResult | null;
      }
    | {
        phase: "reveal";
        card: ApeCardFace;
        result: ApeResult;
        previous: ApeResult | null;
      }
    | { phase: "scores"; table: ApeScore[] }
    | { phase: "end"; table: ApeScore[]; awards: ApeAwards }
  );

export type ApeSeatView = ViewBase & { viewer: "seat"; me: ApeSeat } & (
    | { phase: "rules" }
    | {
        phase: "write";
        perSeat: number;
        mine: ApeInvention[];
        sent: Record<string, number>;
      }
    | {
        phase: "vote";
        card: ApeCardFace;
        own: boolean;
        vote: ApeVote | null;
        bluffed: boolean;
      }
    | {
        phase: "reveal";
        card: ApeCardFace;
        result: ApeResult;
        vote: ApeVote | null;
        gained: number;
        total: number;
        last: boolean;
      }
    | { phase: "scores"; table: ApeScore[] }
    | { phase: "end"; table: ApeScore[]; awards: ApeAwards }
  );

export type ApeView = ApeScreenView | ApeSeatView;

/* --- Text ------------------------------------------------------------------ */

const clean = (value: unknown, max: number) => {
  if (typeof value !== "string") return "";
  const flat = value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return [...flat].slice(0, max).join("").trim();
};

/** What a person typed, tidied and cut to size; null when the title or the plot is missing. */
export const cleanInvention = (
  title: unknown,
  plot: unknown,
): ApeInvention | null => {
  const invention = {
    title: clean(title, APE_TITLE_MAX),
    plot: clean(plot, APE_PLOT_MAX),
  };
  return invention.title && invention.plot ? invention : null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isVote = (value: unknown): value is ApeVote =>
  value === "exists" || value === "invented";

/** For the room: whether a value that came from a phone has the shape of an action. */
export const isApeAction = (value: unknown): value is ApeAction => {
  if (!isRecord(value)) return false;
  switch (value.type) {
    case "begin":
    case "finish":
      return true;
    case "invent":
      return typeof value.title === "string" && typeof value.plot === "string";
    case "vote":
      return Number.isInteger(value.card) && isVote(value.vote);
    case "bluff":
    case "next":
      return Number.isInteger(value.card);
    default:
      return false;
  }
};

/* --- The deck -------------------------------------------------------------- */

const sentBy = (state: ApeState, seatId: string) =>
  state.inventions[seatId] ?? [];

const authorOf = (card: ApeCard) =>
  card.kind === "invented" ? card.author : null;

/** How many inventions of each person come out: the same for everyone who sent any. */
export const shownPerSeat = (state: ApeState) => {
  const counts = state.seats
    .map((seat) => sentBy(state, seat.id).length)
    .filter((count) => count > 0);
  if (counts.length === 0) return 0;
  return Math.min(
    state.seats.length <= BOTH_UP_TO ? APE_PER_SEAT : 1,
    ...counts,
  );
};

const hasNeighbours = (deck: readonly ApeCard[]) =>
  deck.some(
    (card, index) =>
      index > 0 &&
      authorOf(card) !== null &&
      authorOf(card) === authorOf(deck[index - 1]!),
  );

/**
 * The films of the night, in order. Everyone who wrote gets the same number of inventions shown;
 * real films are about half, their exact number drifting with the seed.
 */
export const buildDeck = (state: ApeState): ApeCard[] => {
  const perSeat = shownPerSeat(state);
  const invented: ApeCard[] = state.seats.flatMap((seat) =>
    seededShuffle(sentBy(state, seat.id), `${state.seed}:elige:${seat.id}`)
      .slice(0, perSeat)
      .map((invention): ApeCard => ({
        kind: "invented",
        author: seat.id,
        title: invention.title,
        plot: invention.plot,
        votes: {},
        bluffed: [],
      })),
  );
  const drift =
    REAL_DRIFT[
      Math.floor(seededRandom(`${state.seed}:reales`)() * REAL_DRIFT.length)
    ]!;
  const wanted = Math.max(invented.length, MIN_CARDS - invented.length) + drift;
  const real: ApeCard[] = state.reserve
    .slice(0, Math.max(0, wanted))
    .map((film): ApeCard => ({
      kind: "real",
      tmdbId: film.tmdbId,
      year: film.year,
      title: film.title,
      plot: film.plot,
      votes: {},
      bluffed: [],
    }));
  // Two films by the same person never come out back to back, when the shuffle allows it.
  let deck = seededShuffle([...invented, ...real], `${state.seed}:mazo:0`);
  for (let attempt = 1; attempt < 24 && hasNeighbours(deck); attempt += 1) {
    deck = seededShuffle(
      [...invented, ...real],
      `${state.seed}:mazo:${attempt}`,
    );
  }
  return deck;
};

/* --- Moving on ------------------------------------------------------------- */

const clock = (now: number, ms: number) => ({
  deadline: now + ms,
  phaseMs: ms,
});

const NO_CLOCK = { deadline: null, phaseMs: null } as const;

const openDeck = (state: ApeState, now: number): ApeState => {
  const deck = buildDeck(state);
  if (deck.length === 0)
    return { ...state, deck, turn: 0, phase: "end", ...NO_CLOCK };
  return {
    ...state,
    deck,
    turn: 0,
    phase: "vote",
    ...clock(now, state.timing.voteMs),
  };
};

/** What happens when the phase is over, by the clock or because everyone is done. */
const step = (state: ApeState, now: number): ApeState => {
  switch (state.phase) {
    case "write":
      return openDeck(state, now);
    case "vote":
      return {
        ...state,
        phase: "reveal",
        ...clock(now, state.timing.revealMs),
      };
    case "reveal":
      return state.turn + 1 < state.deck.length
        ? {
            ...state,
            phase: "vote",
            turn: state.turn + 1,
            ...clock(now, state.timing.voteMs),
          }
        : { ...state, phase: "scores", ...clock(now, state.timing.scoresMs) };
    case "scores":
      return { ...state, phase: "end", ...NO_CLOCK };
    default:
      return state;
  }
};

const voters = (state: ApeState, card: ApeCard) =>
  state.seats.filter((seat) => seat.id !== authorOf(card));

const withCard = (state: ApeState, card: ApeCard): ApeState => ({
  ...state,
  deck: state.deck.map((each, index) => (index === state.turn ? card : each)),
});

const settleTiming = (timing: Partial<ApeTiming>): ApeTiming => {
  const pick = (key: keyof ApeTiming) => {
    const value = timing[key];
    return typeof value === "number" && Number.isFinite(value) && value > 0
      ? Math.round(value)
      : APE_TIMING[key];
  };
  return {
    writeMs: pick("writeMs"),
    voteMs: pick("voteMs"),
    revealMs: pick("revealMs"),
    scoresMs: pick("scoresMs"),
  };
};

/**
 * The first state: the rules on screen, waiting for anyone to tap «Empezar». Throws a RangeError
 * when the seats are not 3 to 8 people with different ids: that is the room's mistake, not a play.
 */
export const start = (
  seats: readonly ApeSeat[],
  seed: string,
  content: ApeContent,
  timing: Partial<ApeTiming> = {},
): ApeState => {
  if (seats.length < APE_MIN_SEATS || seats.length > APE_MAX_SEATS) {
    throw new RangeError(
      `¿A poco existe? se juega de ${APE_MIN_SEATS} a ${APE_MAX_SEATS} personas.`,
    );
  }
  if (new Set(seats.map((seat) => seat.id)).size !== seats.length) {
    throw new RangeError("Cada lugar necesita un id distinto.");
  }
  const films = content.films.filter(
    (film, index, all) =>
      all.findIndex((other) => other.tmdbId === film.tmdbId) === index,
  );
  return {
    v: 1,
    game: APE_GAME_ID,
    seed,
    seats: seats.map((seat) => ({
      id: seat.id,
      name: seat.name,
      critter: seat.critter,
      seat: seat.seat,
    })),
    timing: settleTiming(timing),
    phase: "rules",
    ...NO_CLOCK,
    reserve: seededShuffle(films, `${seed}:reserva`)
      .slice(0, APE_RESERVE)
      .map((film) => ({
        tmdbId: film.tmdbId,
        title: film.title,
        plot: film.plot,
        year: film.year,
      })),
    inventions: Object.fromEntries(seats.map((seat) => [seat.id, []])),
    deck: [],
    turn: 0,
  };
};

/** Moves on when the phase's time is up. Returns the same object when nothing changed. */
export const advance = (state: ApeState, now: number): ApeState =>
  state.deadline !== null && now >= state.deadline ? step(state, now) : state;

/**
 * One person's play. Anything out of place (a late vote, a vote on one's own film, an unknown
 * seat, a malformed action) changes nothing and returns the state as it was after `advance`.
 */
export const apply = (
  before: ApeState,
  seatId: string,
  action: ApeAction,
  now: number,
): ApeState => {
  const state = advance(before, now);
  if (!isApeAction(action) || !state.seats.some((seat) => seat.id === seatId))
    return state;
  const card = state.deck[state.turn];
  switch (action.type) {
    case "begin":
      return state.phase === "rules"
        ? { ...state, phase: "write", ...clock(now, state.timing.writeMs) }
        : state;
    case "invent": {
      if (state.phase !== "write") return state;
      const mine = sentBy(state, seatId);
      const invention = cleanInvention(action.title, action.plot);
      if (mine.length >= APE_PER_SEAT || !invention) return state;
      const next: ApeState = {
        ...state,
        inventions: { ...state.inventions, [seatId]: [...mine, invention] },
      };
      return next.seats.every(
        (seat) => sentBy(next, seat.id).length >= APE_PER_SEAT,
      )
        ? step(next, now)
        : next;
    }
    case "vote": {
      if (state.phase !== "vote" || !card || action.card !== state.turn)
        return state;
      if (authorOf(card) === seatId || card.votes[seatId] === action.vote)
        return state;
      const voted = {
        ...card,
        votes: { ...card.votes, [seatId]: action.vote },
      };
      const next = withCard(state, voted);
      return voters(next, voted).every((seat) => voted.votes[seat.id])
        ? step(next, now)
        : next;
    }
    case "bluff": {
      if (state.phase !== "vote" || !card || action.card !== state.turn)
        return state;
      if (authorOf(card) !== seatId || card.bluffed.includes(seatId))
        return state;
      return withCard(state, { ...card, bluffed: [...card.bluffed, seatId] });
    }
    case "next":
      return state.phase === "reveal" && action.card === state.turn
        ? step(state, now)
        : state;
    case "finish":
      return state.phase === "scores" ? step(state, now) : state;
    default:
      return state;
  }
};

/**
 * For a room with a «seguir» button: closes the current phase right now, as if its time had run
 * out. What people already sent or voted counts; the next phase's clock starts at `now`.
 */
export const skip = (before: ApeState, now: number): ApeState => {
  const state = advance(before, now);
  return state.phase === "rules"
    ? { ...state, phase: "write", ...clock(now, state.timing.writeMs) }
    : step(state, now);
};

export const isOver = (state: ApeState) => state.phase === "end";

/** The real films this game dealt, so the room can keep them out of the group's next game. */
export const shownFilmIds = (state: ApeState) =>
  state.deck.flatMap((card) => (card.kind === "real" ? [card.tmdbId] : []));

/* --- Points ---------------------------------------------------------------- */

/** How many cards are already uncovered. */
const revealedCount = (state: ApeState) => {
  if (state.phase === "vote") return state.turn;
  if (state.phase === "reveal")
    return Math.min(state.turn + 1, state.deck.length);
  return state.phase === "scores" || state.phase === "end"
    ? state.deck.length
    : 0;
};

const believers = (card: ApeCard) =>
  Object.values(card.votes).filter((vote) => vote === "exists").length;

/** What one film gave one person: 1 for a right vote; its author, 1 per person who believed it. */
const gainOf = (card: ApeCard, seatId: string) => {
  if (card.kind === "invented" && card.author === seatId)
    return believers(card);
  return card.votes[seatId] === (card.kind === "real" ? "exists" : "invented")
    ? 1
    : 0;
};

/** The scoreboard over the films already uncovered, best first; ties keep the order of the seats. */
export const scoresOf = (state: ApeState): ApeScore[] => {
  const cards = state.deck.slice(0, revealedCount(state));
  const rows = state.seats.map((seat) => {
    const fooled = cards.reduce(
      (sum, card) => sum + (authorOf(card) === seat.id ? believers(card) : 0),
      0,
    );
    const total = cards.reduce((sum, card) => sum + gainOf(card, seat.id), 0);
    return { seatId: seat.id, right: total - fooled, fooled, total };
  });
  return rows
    .map((row) => ({
      ...row,
      place: 1 + rows.filter((other) => other.total > row.total).length,
    }))
    .sort((a, b) => a.place - b.place);
};

const best = (table: readonly ApeScore[], key: "right" | "fooled") => {
  const top = Math.max(0, ...table.map((row) => row[key]));
  return top > 0
    ? {
        seats: table.filter((row) => row[key] === top).map((row) => row.seatId),
        top,
      }
    : null;
};

const awardsOf = (state: ApeState, table: readonly ApeScore[]): ApeAwards => {
  const nose = best(table, "right");
  const liar = best(table, "fooled");
  return {
    winners: table.filter((row) => row.place === 1).map((row) => row.seatId),
    lies: state.deck
      .flatMap((card) =>
        card.kind === "invented"
          ? [
              {
                title: card.title,
                plot: card.plot,
                author: card.author,
                believed: believers(card),
                voters: Object.keys(card.votes).length,
              },
            ]
          : [],
      )
      .sort((a, b) => b.believed - a.believed),
    nose: nose && { seats: nose.seats, right: nose.top },
    liar: liar && { seats: liar.seats, fooled: liar.top },
  };
};

/* --- Views ----------------------------------------------------------------- */

const faceOf = (state: ApeState, index: number): ApeCardFace => {
  const card = state.deck[index]!;
  return {
    n: index + 1,
    total: state.deck.length,
    title: card.title,
    plot: card.plot,
  };
};

const resultOf = (state: ApeState, index: number): ApeResult => {
  const card = state.deck[index]!;
  const who = (vote: ApeVote | undefined) =>
    voters(state, card)
      .filter((seat) => card.votes[seat.id] === vote)
      .map((seat) => seat.id);
  const base = {
    n: index + 1,
    title: card.title,
    plot: card.plot,
    exists: who("exists"),
    invented: who("invented"),
    silent: who(undefined),
  };
  return card.kind === "real"
    ? { ...base, real: true, year: card.year, tmdbId: card.tmdbId }
    : { ...base, real: false, author: card.author };
};

/** Who already tapped something, in seat order: voters and the author who pretended to. */
const answeredOf = (state: ApeState, card: ApeCard) =>
  state.seats
    .filter(
      (seat) =>
        card.votes[seat.id] !== undefined || card.bluffed.includes(seat.id),
    )
    .map((seat) => seat.id);

const sentOf = (state: ApeState) =>
  Object.fromEntries(
    state.seats.map((seat) => [seat.id, sentBy(state, seat.id).length]),
  );

const previousOf = (state: ApeState) =>
  state.turn > 0 ? resultOf(state, state.turn - 1) : null;

const screenView = (state: ApeState, base: ViewBase): ApeScreenView => {
  const common = { ...base, viewer: "screen" as const };
  const card = state.deck[state.turn];
  switch (state.phase) {
    case "rules":
      return { ...common, phase: "rules" };
    case "write":
      return {
        ...common,
        phase: "write",
        perSeat: APE_PER_SEAT,
        sent: sentOf(state),
      };
    case "vote":
      return {
        ...common,
        phase: "vote",
        card: faceOf(state, state.turn),
        answered: answeredOf(state, card!),
        previous: previousOf(state),
      };
    case "reveal":
      return {
        ...common,
        phase: "reveal",
        card: faceOf(state, state.turn),
        result: resultOf(state, state.turn),
        previous: previousOf(state),
      };
    case "scores":
      return { ...common, phase: "scores", table: scoresOf(state) };
    case "end": {
      const table = scoresOf(state);
      return { ...common, phase: "end", table, awards: awardsOf(state, table) };
    }
  }
};

const seatView = (
  state: ApeState,
  base: ViewBase,
  me: ApeSeat,
): ApeSeatView => {
  const common = { ...base, viewer: "seat" as const, me };
  const card = state.deck[state.turn];
  switch (state.phase) {
    case "rules":
      return { ...common, phase: "rules" };
    case "write":
      return {
        ...common,
        phase: "write",
        perSeat: APE_PER_SEAT,
        mine: sentBy(state, me.id).map((invention) => ({ ...invention })),
        sent: sentOf(state),
      };
    case "vote": {
      const own = authorOf(card!) === me.id;
      return {
        ...common,
        phase: "vote",
        card: faceOf(state, state.turn),
        own,
        vote: card!.votes[me.id] ?? null,
        bluffed: own && card!.bluffed.includes(me.id),
      };
    }
    case "reveal":
      return {
        ...common,
        phase: "reveal",
        card: faceOf(state, state.turn),
        result: resultOf(state, state.turn),
        vote: card!.votes[me.id] ?? null,
        gained: gainOf(card!, me.id),
        total: scoresOf(state).find((row) => row.seatId === me.id)?.total ?? 0,
        last: state.turn + 1 >= state.deck.length,
      };
    case "scores":
      return { ...common, phase: "scores", table: scoresOf(state) };
    case "end": {
      const table = scoresOf(state);
      return { ...common, phase: "end", table, awards: awardsOf(state, table) };
    }
  }
};

/**
 * What the shared screen or one person may see right now. A seat that is not in the game gets null.
 * Before a film's reveal nothing here depends on who wrote it, on whether it is real or on what
 * the others voted: only on its title, its plot and on who already answered.
 */
export function view(
  state: ApeState,
  viewer: { kind: "screen" },
): ApeScreenView;
export function view(
  state: ApeState,
  viewer: { kind: "seat"; seatId: string },
): ApeSeatView | null;
export function view(state: ApeState, viewer: ApeViewer): ApeView | null;
export function view(state: ApeState, viewer: ApeViewer): ApeView | null {
  const base: ViewBase = {
    game: APE_GAME_ID,
    seats: state.seats.map((seat) => ({ ...seat })),
    deadline: state.deadline,
    phaseMs: state.phaseMs,
  };
  if (viewer.kind === "screen") return screenView(state, base);
  const me = state.seats.find((seat) => seat.id === viewer.seatId);
  return me ? seatView(state, base, { ...me }) : null;
}

/** Everything the room needs to run this game, in one object. */
export const aPocoExiste = {
  id: APE_GAME_ID,
  name: "¿A poco existe?",
  minSeats: APE_MIN_SEATS,
  maxSeats: APE_MAX_SEATS,
  start,
  apply,
  advance,
  view,
  skip,
  isOver,
  isAction: isApeAction,
} as const;
