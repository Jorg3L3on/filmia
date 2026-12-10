import { parseOmdbAwards } from "@/lib/awards";
import { seededShuffle } from "@/lib/juegos/seed";

/**
 * Mayor o menor en grupo (FIL-I70): a party mode of Mayor o menor played on one shared screen.
 * Whoever hosts opens Filmia, types the players' names (all inside their account), starts the
 * partida and shares that screen to the TV. Players take turns in list order: a hit is +3 and the
 * same person keeps going, a miss costs nothing and passes the turn. Categories change every
 * `GRUPO_STEPS_PER_CATEGORY` films. Pure: categories, decks, the reducer and the podium. The
 * state lives in the host's browser (no table): nothing here touches the database.
 */

export const GRUPO_ID = "grupo";
export const GRUPO_PATH = "/extras/mayor-o-menor/grupo";
export const GRUPO_STORAGE_KEY = "filmia.grupo.partida.v1";
export const GRUPO_GROUP_KEY = "filmia.grupo.jugadores.v1";

export const GRUPO_MAX_PLAYERS = 24;
export const GRUPO_NAME_MAX = 18;
/** Answers before the category changes. */
export const GRUPO_STEPS_PER_CATEGORY = 10;
export const GRUPO_POINTS_PER_HIT = 3;
/** The gear's ± buttons. */
export const GRUPO_ADJUST = 3;

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export const GRUPO_CATEGORY_IDS = ["taquilla", "duracion", "oscares", "imdb"] as const;
export type GrupoCategoryId = (typeof GRUPO_CATEGORY_IDS)[number];
export const isGrupoCategory = (value: unknown): value is GrupoCategoryId =>
  GRUPO_CATEGORY_IDS.includes(value as GrupoCategoryId);

/** What a category may read of a `Catalog` row. */
export type GrupoCandidate = {
  id: string;
  name: string;
  year: number | null;
  posterPath: string | null;
  posterAmbient: string | null;
  imdbRating: number | null;
  imdbVotes: number | null;
  runtimeMinutes: number | null;
  revenueUsd: number | null;
  awards: string | null;
};

export type GrupoCategory = {
  id: GrupoCategoryId;
  label: string;
  /** Under the name on the category card. */
  ask: string;
  /** Small caption above each number. */
  caption: string;
  valueOf: (film: GrupoCandidate) => number | null;
  format: (value: number) => string;
  /** The widest value this category can show: sizes both cards alike, so the hidden one gives nothing away. */
  widest: string;
  /** «¿Barbie ganó más o menos que Oppenheimer?» */
  question: (left: string, right: string) => string;
  /** The answer button meaning «the hidden one is lower», then «higher». */
  lower: string;
  higher: string;
  /** Pairs closer than this are never asked: nobody should lose on a rounding. */
  isTooClose: (a: number, b: number) => boolean;
  /** Pairs farther than this are used only when nothing closer is left (too obvious). */
  isTooFar: (a: number, b: number) => boolean;
  /** The revealed difference: «$470 M más», «12 min menos». */
  difference: (shown: number, hidden: number) => string;
};

const MILLION = 1_000_000;
const groupThousands = (value: number) => Math.round(value).toLocaleString("en-US");

/** «$1,446 M», «$976 M», «$4.2 M». */
export const formatBoxOffice = (usd: number) => {
  const millions = usd / MILLION;
  return millions >= 10 ? `$${groupThousands(millions)} M` : `$${(Math.round(millions * 10) / 10).toFixed(1)} M`;
};

/** «2 h 31 min», «45 min», «2 h». */
export const formatRuntime = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours === 0 ? `${rest} min` : rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};

export const formatOscars = (count: number) => (count === 0 ? "Ninguno" : count === 1 ? "1 Óscar" : `${count} Óscares`);

/** Óscares won, from OMDb's sentence: 0 when it names no Oscar win (nominations count as 0). */
export const oscarsWon = (awards: string | null | undefined): number | null => {
  if (awards == null) return null;
  const summary = parseOmdbAwards(awards);
  if (summary == null) return 0;
  return summary.major === "oscar" ? summary.majorWon : 0;
};

/** Box office under this is TMDB noise (a $12 «revenue»), never a real number. */
export const GRUPO_MIN_BOX_OFFICE = MILLION;

const sign = (shown: number, hidden: number) => (hidden > shown ? "más" : "menos");

export const GRUPO_CATEGORIES: Record<GrupoCategoryId, GrupoCategory> = {
  taquilla: {
    id: "taquilla",
    label: "Taquilla",
    ask: "¿Ganó más o menos en taquilla?",
    caption: "Taquilla mundial",
    valueOf: (film) => (film.revenueUsd != null && film.revenueUsd >= GRUPO_MIN_BOX_OFFICE ? film.revenueUsd : null),
    format: formatBoxOffice,
    widest: "$2,999 M",
    question: (left, right) => `¿${right} ganó más o menos que ${left}?`,
    lower: "Menos",
    higher: "Más",
    // 6 % apart at least; more than 6× apart is too easy.
    isTooClose: (a, b) => Math.abs(a - b) / Math.max(a, b) < 0.06,
    isTooFar: (a, b) => Math.max(a, b) / Math.min(a, b) > 6,
    difference: (shown, hidden) => `${formatBoxOffice(Math.abs(hidden - shown))} ${sign(shown, hidden)}`,
  },
  duracion: {
    id: "duracion",
    label: "Duración",
    ask: "¿Dura más o menos?",
    caption: "Duración",
    valueOf: (film) => (film.runtimeMinutes != null && film.runtimeMinutes >= 40 ? film.runtimeMinutes : null),
    format: formatRuntime,
    widest: "3 h 59 min",
    question: (left, right) => `¿${right} dura más o menos que ${left}?`,
    lower: "Menos",
    higher: "Más",
    isTooClose: (a, b) => Math.abs(a - b) < 4,
    isTooFar: (a, b) => Math.abs(a - b) > 50,
    difference: (shown, hidden) => `${formatRuntime(Math.abs(hidden - shown))} ${sign(shown, hidden)}`,
  },
  oscares: {
    id: "oscares",
    label: "Óscares",
    ask: "¿Ganó más o menos Óscares?",
    caption: "Óscares ganados",
    valueOf: (film) => oscarsWon(film.awards),
    format: formatOscars,
    widest: "11 Óscares",
    question: (left, right) => `¿${right} ganó más o menos Óscares que ${left}?`,
    lower: "Menos",
    higher: "Más",
    isTooClose: (a, b) => a === b,
    isTooFar: (a, b) => Math.abs(a - b) > 6,
    difference: (shown, hidden) => {
      const gap = Math.abs(hidden - shown);
      return `${gap} ${gap === 1 ? "Óscar" : "Óscares"} ${sign(shown, hidden)}`;
    },
  },
  imdb: {
    id: "imdb",
    label: "Nota de IMDb",
    ask: "¿Tiene mejor o peor nota?",
    caption: "Nota de IMDb",
    valueOf: (film) => (film.imdbRating == null ? null : Math.round(film.imdbRating * 10) / 10),
    format: (value) => value.toFixed(1),
    widest: "9.9",
    question: (left, right) => `¿${right} tiene mejor o peor nota que ${left}?`,
    lower: "Peor",
    higher: "Mejor",
    isTooClose: (a, b) => Math.abs(a - b) < 0.3 - 1e-9,
    isTooFar: (a, b) => Math.abs(a - b) > 1.8,
    difference: (shown, hidden) => `${Math.abs(hidden - shown).toFixed(1)} ${hidden > shown ? "mejor" : "peor"}`,
  },
};

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

export const GRUPO_FAME = {
  /** «Las conoce todo mundo». */
  todos: 150_000,
  /** «Para cinéfilos»: the single-player game's floor. */
  cinefilos: 25_000,
} as const;
export type GrupoFame = keyof typeof GRUPO_FAME;
export const isGrupoFame = (value: unknown): value is GrupoFame => value === "todos" || value === "cinefilos";

export const GRUPO_LENGTHS = {
  corta: 1,
  normal: 2,
  libre: null,
} as const;
export type GrupoLength = keyof typeof GRUPO_LENGTHS;
export const isGrupoLength = (value: unknown): value is GrupoLength =>
  value === "corta" || value === "normal" || value === "libre";

/** Rounds a deck carries in «Libre»; the partida ends on its own after them. */
export const GRUPO_FREE_ROUNDS = 6;

export type GrupoSetup = {
  names: string[];
  categories: GrupoCategoryId[];
  length: GrupoLength;
  fame: GrupoFame;
};

/** A name as typed: trimmed, inner spaces collapsed, cut to the limit. */
export const cleanName = (raw: string) => raw.replace(/\s+/g, " ").trim().slice(0, GRUPO_NAME_MAX);

/**
 * What the name field accepts: one name, or a pasted list (commas, semicolons, new lines). Empty
 * pieces and names already in the group (any case) are dropped.
 */
export const splitNames = (raw: string, existing: readonly string[] = []) => {
  const seen = new Set(existing.map((name) => name.toLocaleLowerCase("es-MX")));
  const out: string[] = [];
  for (const piece of raw.split(/[,;\n]+/)) {
    const name = cleanName(piece);
    const key = name.toLocaleLowerCase("es-MX");
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
};

/** «unos 40 min»: about a minute per answer, whatever the group size. */
export const estimateMinutes = (setup: Pick<GrupoSetup, "categories" | "length">) => {
  const rounds = GRUPO_LENGTHS[setup.length];
  if (rounds == null) return null;
  return Math.round((rounds * setup.categories.length * GRUPO_STEPS_PER_CATEGORY) / 5) * 5;
};

// ---------------------------------------------------------------------------
// Decks
// ---------------------------------------------------------------------------

/** A film as the client gets it: its number is in the deck, shown only once answered. */
export type GrupoFilm = {
  id: string;
  name: string;
  year: number | null;
  posterPath: string | null;
  posterAmbient: string | null;
  value: number;
};

export const filmsPerCategory = (length: GrupoLength) =>
  (GRUPO_LENGTHS[length] ?? GRUPO_FREE_ROUNDS) * GRUPO_STEPS_PER_CATEGORY + 1;

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * One category's chain: film i is shown, film i + 1 hidden. Never a film twice, never two
 * neighbours too close to call, and neighbours too far apart only when nothing better is left.
 * The same pool, category and seed always give the same chain. Shorter than `length` only when
 * the pool runs out.
 */
export const buildChain = (input: {
  pool: readonly GrupoCandidate[];
  category: GrupoCategoryId;
  seed: string;
  length: number;
  minVotes: number;
}): GrupoFilm[] => {
  const category = GRUPO_CATEGORIES[input.category];
  const playable = input.pool
    .filter((film) => film.posterPath != null && (film.imdbVotes ?? 0) >= input.minVotes && category.valueOf(film) != null)
    .sort(byId);
  const remaining = seededShuffle(playable, `${input.category}|${input.seed}`);
  const out: GrupoCandidate[] = [];
  while (out.length < input.length && remaining.length > 0) {
    const previous = out.at(-1);
    let index = 0;
    if (previous) {
      const prev = category.valueOf(previous)!;
      const fair = (film: GrupoCandidate) => {
        const value = category.valueOf(film)!;
        return !category.isTooClose(prev, value) && !category.isTooFar(prev, value);
      };
      index = remaining.findIndex(fair);
      if (index < 0) index = remaining.findIndex((film) => !category.isTooClose(prev, category.valueOf(film)!));
      if (index < 0) break;
    }
    out.push(remaining.splice(index, 1)[0]!);
  }
  return out.map((film) => ({
    id: film.id,
    name: film.name,
    year: film.year,
    posterPath: film.posterPath,
    posterAmbient: film.posterAmbient,
    value: category.valueOf(film)!,
  }));
};

export type GrupoDecks = Partial<Record<GrupoCategoryId, GrupoFilm[]>>;

// ---------------------------------------------------------------------------
// The partida
// ---------------------------------------------------------------------------

export type GrupoPlayer = {
  id: string;
  name: string;
  points: number;
  /** Hits in a row on the current turn. */
  streak: number;
  /** Longest streak of the partida: breaks ties on the podium. */
  best: number;
};

export type GrupoGuess = "lower" | "higher";

export type GrupoPhase = "intro" | "ask" | "reveal" | "end";

export type GrupoLast = {
  playerId: string;
  guess: GrupoGuess;
  ok: boolean;
  /** The streak this answer made (hits) or ended (misses). */
  streak: number;
  /** Points the turn added so far, for «+9 en su turno». */
  turnPoints: number;
};

/** Everything that changes; `GrupoState` adds the decks and the last snapshot. */
export type GrupoCore = {
  players: GrupoPlayer[];
  /** Index into `players`. */
  turn: number;
  categories: GrupoCategoryId[];
  /** Index into `categories`. */
  categoryIndex: number;
  /** 1-based. */
  round: number;
  /** Answers given in this category stint, 0…GRUPO_STEPS_PER_CATEGORY. */
  step: number;
  /** Per category, the deck index of the shown film. */
  cursor: Partial<Record<GrupoCategoryId, number>>;
  phase: GrupoPhase;
  last: GrupoLast | null;
  /** Points the current turn has made. */
  turnPoints: number;
  /** Every film shown, in order (no repeats): «las películas de la noche». */
  shown: string[];
  sound: boolean;
};

export type GrupoState = GrupoCore & {
  v: 1;
  id: string;
  startedAt: string;
  length: GrupoLength;
  fame: GrupoFame;
  decks: GrupoDecks;
  /** The state before the last answer: «Deshacer». Null once the next film is up. */
  undo: GrupoCore | null;
};

const coreOf = (state: GrupoState): GrupoCore => ({
  players: state.players.map((player) => ({ ...player })),
  turn: state.turn,
  categories: [...state.categories],
  categoryIndex: state.categoryIndex,
  round: state.round,
  step: state.step,
  cursor: { ...state.cursor },
  phase: state.phase,
  last: state.last ? { ...state.last } : null,
  turnPoints: state.turnPoints,
  shown: [...state.shown],
  sound: state.sound,
});

let idCounter = 0;
/** Player ids only need to be unique within one partida. */
export const newPlayerId = () => {
  idCounter += 1;
  return `j${Date.now().toString(36)}${idCounter.toString(36)}`;
};

const playersFrom = (names: readonly string[]): GrupoPlayer[] =>
  names.map((name) => ({ id: newPlayerId(), name, points: 0, streak: 0, best: 0 }));

export const currentCategory = (state: GrupoCore): GrupoCategoryId => state.categories[state.categoryIndex]!;

/** The pair on screen: [shown, hidden], or null when the deck ran out. */
export const currentPair = (state: GrupoState): [GrupoFilm, GrupoFilm] | null => {
  const category = currentCategory(state);
  const deck = state.decks[category] ?? [];
  const at = state.cursor[category] ?? 0;
  const left = deck[at];
  const right = deck[at + 1];
  return left && right ? [left, right] : null;
};

/** The pair after this one in the current category (to preload its poster). */
export const nextHidden = (state: GrupoState): GrupoFilm | null => {
  const category = currentCategory(state);
  const deck = state.decks[category] ?? [];
  return deck[(state.cursor[category] ?? 0) + 2] ?? null;
};

const markShown = (shown: string[], ...ids: string[]) => {
  for (const id of ids) if (!shown.includes(id)) shown.push(id);
  return shown;
};

/** A partida ready for its first category card. */
export const startPartida = (input: {
  id: string;
  setup: GrupoSetup;
  decks: GrupoDecks;
  now?: Date;
}): GrupoState => {
  const categories = input.setup.categories.filter((category) => (input.decks[category]?.length ?? 0) >= 2);
  if (categories.length === 0) throw new Error("Sin películas para ninguna categoría.");
  const names = input.setup.names.map(cleanName).filter(Boolean).slice(0, GRUPO_MAX_PLAYERS);
  if (names.length === 0) throw new Error("Hace falta al menos un nombre.");
  return {
    v: 1,
    id: input.id,
    startedAt: (input.now ?? new Date()).toISOString(),
    length: input.setup.length,
    fame: input.setup.fame,
    decks: input.decks,
    undo: null,
    players: playersFrom(names),
    turn: 0,
    categories,
    categoryIndex: 0,
    round: 1,
    step: 0,
    cursor: Object.fromEntries(categories.map((category) => [category, 0])),
    phase: "intro",
    last: null,
    turnPoints: 0,
    shown: [],
    sound: true,
  };
};

export type GrupoAction =
  | { type: "begin" }
  | { type: "answer"; guess: GrupoGuess }
  | { type: "next" }
  | { type: "undo" }
  | { type: "adjust"; playerId: string; delta: number }
  | { type: "give-turn"; playerId: string }
  | { type: "add-player"; name: string }
  | { type: "remove-player"; playerId: string }
  | { type: "move-player"; playerId: string; by: -1 | 1 }
  | { type: "skip-category" }
  | { type: "restart" }
  | { type: "finish" }
  | { type: "sound"; on: boolean };

const roundsOf = (state: GrupoState) => GRUPO_LENGTHS[state.length] ?? GRUPO_FREE_ROUNDS;

/** Moves to the next category card (or the podium when the rounds are over or the decks ran out). */
const toNextCategory = (state: GrupoState): GrupoState => {
  let categoryIndex = state.categoryIndex + 1;
  let round = state.round;
  if (categoryIndex >= state.categories.length) {
    categoryIndex = 0;
    round += 1;
  }
  const next = { ...state, categoryIndex, round, step: 0 };
  if (round > roundsOf(state) || !hasPairsLeft(next)) return { ...next, round: state.round, categoryIndex: state.categoryIndex, phase: "end" };
  // A category whose deck ran out is skipped.
  if (currentPair(next) == null) return toNextCategory(next);
  return { ...next, phase: "intro" };
};

const hasPairsLeft = (state: GrupoState) =>
  state.categories.some((category) => (state.cursor[category] ?? 0) + 1 < (state.decks[category]?.length ?? 0));

const passTurn = (state: GrupoCore) => (state.players.length === 0 ? 0 : (state.turn + 1) % state.players.length);

/** The partida's only writer. Unknown or out-of-phase actions return the same state. */
export const grupoReducer = (state: GrupoState, action: GrupoAction): GrupoState => {
  switch (action.type) {
    case "begin": {
      if (state.phase !== "intro") return state;
      const pair = currentPair(state);
      if (!pair) return toNextCategory(state);
      return { ...state, phase: "ask", shown: markShown([...state.shown], pair[0].id, pair[1].id) };
    }
    case "answer": {
      if (state.phase !== "ask") return state;
      const pair = currentPair(state);
      const player = state.players[state.turn];
      if (!pair || !player) return state;
      const [left, right] = pair;
      const truth: GrupoGuess = right.value > left.value ? "higher" : "lower";
      const ok = truth === action.guess;
      const streak = ok ? player.streak + 1 : player.streak;
      const turnPoints = state.turnPoints + (ok ? GRUPO_POINTS_PER_HIT : 0);
      const players = state.players.map((each) =>
        each.id !== player.id
          ? each
          : ok
            ? { ...each, points: each.points + GRUPO_POINTS_PER_HIT, streak, best: Math.max(each.best, streak) }
            : { ...each, streak: 0 },
      );
      return {
        ...state,
        undo: coreOf(state),
        players,
        phase: "reveal",
        turnPoints,
        last: { playerId: player.id, guess: action.guess, ok, streak, turnPoints },
      };
    }
    case "next": {
      if (state.phase !== "reveal" || !state.last) return state;
      const category = currentCategory(state);
      const cursor = { ...state.cursor, [category]: (state.cursor[category] ?? 0) + 1 };
      const missed = !state.last.ok;
      const base: GrupoState = {
        ...state,
        undo: null,
        cursor,
        step: state.step + 1,
        turn: missed ? passTurn(state) : state.turn,
        turnPoints: missed ? 0 : state.turnPoints,
        last: null,
      };
      if (base.step >= GRUPO_STEPS_PER_CATEGORY || currentPair(base) == null) return toNextCategory(base);
      const pair = currentPair(base)!;
      return { ...base, phase: "ask", shown: markShown([...base.shown], pair[1].id) };
    }
    case "undo": {
      if (state.phase !== "reveal" || !state.undo) return state;
      return { ...state, ...state.undo, sound: state.sound, undo: null };
    }
    case "adjust": {
      if (!Number.isFinite(action.delta) || action.delta === 0) return state;
      return {
        ...state,
        players: state.players.map((player) =>
          player.id === action.playerId ? { ...player, points: Math.max(0, player.points + Math.trunc(action.delta)) } : player,
        ),
      };
    }
    case "give-turn": {
      const index = state.players.findIndex((player) => player.id === action.playerId);
      if (index < 0 || index === state.turn || state.phase === "reveal") return state;
      return {
        ...state,
        turn: index,
        turnPoints: 0,
        players: state.players.map((player, at) => (at === state.turn ? { ...player, streak: 0 } : player)),
      };
    }
    case "add-player": {
      const [name] = splitNames(action.name, state.players.map((player) => player.name));
      if (!name || state.players.length >= GRUPO_MAX_PLAYERS) return state;
      return { ...state, players: [...state.players, { id: newPlayerId(), name, points: 0, streak: 0, best: 0 }] };
    }
    case "remove-player": {
      const index = state.players.findIndex((player) => player.id === action.playerId);
      if (index < 0 || state.players.length <= 1 || state.phase === "reveal") return state;
      const players = state.players.filter((player) => player.id !== action.playerId);
      // Removing the one playing hands the turn to whoever came next in the list.
      const turn = index < state.turn ? state.turn - 1 : index === state.turn ? state.turn % players.length : state.turn;
      return { ...state, players, turn, turnPoints: index === state.turn ? 0 : state.turnPoints };
    }
    case "move-player": {
      const index = state.players.findIndex((player) => player.id === action.playerId);
      const target = index + action.by;
      if (index < 0 || target < 0 || target >= state.players.length) return state;
      const players = [...state.players];
      [players[index], players[target]] = [players[target]!, players[index]!];
      const turnId = state.players[state.turn]?.id;
      return { ...state, players, turn: Math.max(0, players.findIndex((player) => player.id === turnId)) };
    }
    case "skip-category": {
      if (state.phase === "end") return state;
      // A pending reveal is settled first, so the answer counts and nothing is shown twice.
      const settled = state.phase === "reveal" ? grupoReducer(state, { type: "next" }) : state;
      if (settled.phase === "end" || settled.categoryIndex !== state.categoryIndex || settled.round !== state.round) {
        return settled.phase === "intro" || settled.phase === "end" ? { ...settled, undo: null } : settled;
      }
      const category = currentCategory(settled);
      // The shown film of the stint stays unused; move past the one already revealed on screen.
      const moved = settled.phase === "ask" ? { ...settled.cursor, [category]: (settled.cursor[category] ?? 0) + 1 } : settled.cursor;
      return toNextCategory({ ...settled, cursor: moved, undo: null, last: null });
    }
    case "restart": {
      // The decks go on where they were, so the new partida never asks a pair of the night again:
      // a film on screen now becomes the next shown one of its category.
      const category = currentCategory(state);
      const onScreen = state.phase === "ask" || state.phase === "reveal";
      const cursor = onScreen ? { ...state.cursor, [category]: (state.cursor[category] ?? 0) + 1 } : state.cursor;
      const fresh: GrupoState = { ...state, cursor };
      return {
        ...fresh,
        undo: null,
        players: state.players.map((player) => ({ ...player, points: 0, streak: 0, best: 0 })),
        turn: 0,
        categoryIndex: 0,
        round: 1,
        step: 0,
        phase: hasPairsLeft(fresh) ? "intro" : "end",
        last: null,
        turnPoints: 0,
      };
    }
    case "finish":
      return state.phase === "end" ? state : { ...state, undo: null, phase: "end" };
    case "sound":
      return { ...state, sound: action.on };
    default:
      return state;
  }
};

/** Final order: points, then the longest streak, then whoever is earlier in the list. */
export const podium = (players: readonly GrupoPlayer[]) =>
  players
    .map((player, index) => ({ player, index }))
    .sort((a, b) => b.player.points - a.player.points || b.player.best - a.player.best || a.index - b.index)
    .map(({ player }, rank) => ({ ...player, rank: rank + 1 }));

/** The films of the night, in the order they appeared, with their numbers. */
export const filmsOfTheNight = (state: GrupoState): GrupoFilm[] => {
  const all = new Map<string, GrupoFilm>();
  for (const deck of Object.values(state.decks)) for (const film of deck ?? []) all.set(film.id, film);
  return state.shown.flatMap((id) => {
    const film = all.get(id);
    return film ? [film] : [];
  });
};

/** A stored partida, if it is one this version can play; anything else is dropped. */
export const parseStoredPartida = (raw: string | null): GrupoState | null => {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<GrupoState>;
    if (
      value?.v !== 1 ||
      typeof value.id !== "string" ||
      !Array.isArray(value.players) ||
      value.players.length === 0 ||
      !Array.isArray(value.categories) ||
      value.categories.length === 0 ||
      !value.categories.every(isGrupoCategory) ||
      typeof value.decks !== "object" ||
      value.decks == null ||
      !["intro", "ask", "reveal", "end"].includes(value.phase as string) ||
      typeof value.turn !== "number" ||
      value.turn < 0 ||
      value.turn >= value.players.length ||
      typeof value.categoryIndex !== "number" ||
      value.categories[value.categoryIndex] == null
    ) {
      return null;
    }
    return value as GrupoState;
  } catch {
    return null;
  }
};
