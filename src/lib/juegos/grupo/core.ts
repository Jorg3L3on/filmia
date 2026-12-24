import { parseOmdbAwards } from "@/lib/awards";
import { hashSeed, seededShuffle } from "@/lib/juegos/seed";

/**
 * Mayor o menor en grupo (FIL-I70, modes FIL-I71): a party mode of Mayor o menor played on one
 * shared screen. Whoever hosts opens Filmia, types the players' names (all inside their account),
 * starts the partida and shares that screen to the TV. Three ways to play (`GrupoMode`):
 * - «Clásico»: a hit is +3 and the same person keeps going, a miss passes the turn.
 * - «El bote»: each hit of a turn goes into a pot and is worth one more than the last (1, 2, 3…).
 *   After a hit the player stops («Me planto», the pot becomes points) or goes on; a miss loses it.
 * - «Equipos»: two teams with a captain that rotates every turn, a pot per turn as in «El bote».
 *   When a team misses, the other one gets one answer on the next film to steal the pot.
 * Categories change every `GRUPO_STEPS_PER_CATEGORY` films. Pure: categories, decks, the reducer
 * and the podium. The state lives in the host's browser (no table): nothing here touches the database.
 */

export const GRUPO_ID = "grupo";
export const GRUPO_PATH = "/extras/mayor-o-menor/grupo";
export const GRUPO_STORAGE_KEY = "filmia.grupo.partida.v1";
export const GRUPO_GROUP_KEY = "filmia.grupo.jugadores.v1";
/** Set once «Cómo se juega» was read in this browser (FIL-I97). */
export const GRUPO_RULES_KEY = "filmia.grupo.reglas.v2";

export const GRUPO_MAX_PLAYERS = 24;
export const GRUPO_NAME_MAX = 18;
/** Answers before the category changes. */
export const GRUPO_STEPS_PER_CATEGORY = 10;
/** «Clásico»: what every hit is worth. */
export const GRUPO_POINTS_PER_HIT = 3;
/** The gear's ± buttons. */
export const GRUPO_ADJUST = 3;

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export const GRUPO_CATEGORY_IDS = ["taquilla", "presupuesto", "duracion", "oscares", "nominaciones", "imdb", "actores", "estreno"] as const;
export type GrupoCategoryId = (typeof GRUPO_CATEGORY_IDS)[number];
/** What a partida starts with: the classic four, so the first night stays short as categories grow. */
export const GRUPO_DEFAULT_CATEGORY_IDS: readonly GrupoCategoryId[] = GRUPO_CATEGORY_IDS.slice(0, 4);
export const isGrupoCategory = (value: unknown): value is GrupoCategoryId =>
  GRUPO_CATEGORY_IDS.includes(value as GrupoCategoryId);

/** What a category may read of a `Catalog` row. */
export type GrupoCandidate = {
  id: string;
  name: string;
  /** The title as released; shown under `name` when it differs (FIL-I71-5). */
  originalName?: string | null;
  year: number | null;
  posterPath: string | null;
  posterAmbient: string | null;
  imdbRating: number | null;
  imdbVotes: number | null;
  runtimeMinutes: number | null;
  revenueUsd: number | null;
  budgetUsd: number | null;
  awards: string | null;
  /** Actores (FIL-I72-3): a person, not a film. `posterPath` is then their TMDB photo. */
  person?: boolean;
  /** Released movies the person acted in (TMDB, cached in `GrupoActor`). */
  movieCount?: number | null;
  /** Óscar nominations, wins included (FIL-I72-1): filled on the server from the Academy data; 0 when it has none, null without an IMDb id. */
  nominations?: number | null;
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
  /** What the cards are: «film» (default) or a «person» with a photo (Actores). */
  subject?: "film" | "person";
  /** Films this category may ask about on `asOf` (Óscares: only once their ceremony is past). */
  isFair?: (film: GrupoCandidate, asOf: Date) => boolean;
  /** The revealed difference: «$470 M más», «12 min menos». */
  difference: (shown: number, hidden: number) => string;
  /** The year shows under a film's title, which would give this category's answer away while it is hidden. */
  hidesYear?: boolean;
};

const MILLION = 1_000_000;
const groupThousands = (value: number) => Math.round(value).toLocaleString("en-US");

/** «$1,446 M», «$976 M», «$4.2 M». */
export const formatBoxOffice = (usd: number) => {
  const millions = usd / MILLION;
  return millions >= 10 ? `$${groupThousands(millions)} M` : `$${(Math.round(millions * 10) / 10).toFixed(1)} M`;
};

/** The dollars `formatBoxOffice` shows: whole millions from $10 M, tenths below. */
const shownBoxOffice = (usd: number) => {
  const millions = usd / MILLION;
  return (millions >= 10 ? Math.round(millions) : Math.round(millions * 10) / 10) * MILLION;
};

/** «2 h 31 min», «45 min», «2 h». */
export const formatRuntime = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours === 0 ? `${rest} min` : rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};

export const formatNominations = (count: number) =>
  count === 0 ? "Ninguna" : count === 1 ? "1 nominación" : `${count} nominaciones`;

export const formatOscars = (count: number) => (count === 0 ? "Ninguno" : count === 1 ? "1 Óscar" : `${count} Óscares`);

/** Óscares won, from OMDb's sentence: 0 when it names no Oscar win (nominations count as 0). */
export const oscarsWon = (awards: string | null | undefined): number | null => {
  if (awards == null) return null;
  const summary = parseOmdbAwards(awards);
  if (summary == null) return 0;
  return summary.major === "oscar" ? summary.majorWon : 0;
};

/**
 * The newest release year whose Óscares have been handed out on `asOf`: the ceremony for a year's
 * films is in late February or March of the next year, so from April on last year's count is final.
 */
export const lastYearWithCeremony = (asOf: Date) => asOf.getUTCFullYear() - (asOf.getUTCMonth() >= 3 ? 1 : 2);

/** Box office under this is TMDB noise (a $12 «revenue»), never a real number. */
export const GRUPO_MIN_BOX_OFFICE = MILLION;

/** A budget under this is TMDB noise or a home video, never one to ask about. */
export const GRUPO_MIN_BUDGET = 500_000;

export const formatMovieCount = (count: number) => (count === 1 ? "1 película" : `${count} películas`);

const sign = (shown: number, hidden: number) => (hidden > shown ? "más" : "menos");

/** Release years below this are bad data, never a film worth asking about. */
export const GRUPO_MIN_YEAR = 1900;

/** The year to print under a film's title: none while it would give the answer away. */
export const visibleYear = (category: GrupoCategoryId, year: number | null, revealed: boolean) =>
  GRUPO_CATEGORIES[category].hidesYear && !revealed ? null : year;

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
    // From the numbers on screen, so «$286 M» and «$427 M» read «$141 M más», not the raw gap (FIL-76).
    difference: (shown, hidden) => `${formatBoxOffice(Math.abs(shownBoxOffice(hidden) - shownBoxOffice(shown)))} ${sign(shown, hidden)}`,
  },
  presupuesto: {
    id: "presupuesto",
    label: "Presupuesto",
    ask: "¿Costó más o menos?",
    caption: "Presupuesto",
    valueOf: (film) => (film.budgetUsd != null && film.budgetUsd >= GRUPO_MIN_BUDGET ? film.budgetUsd : null),
    format: formatBoxOffice,
    widest: "$999 M",
    question: (left, right) => `¿${right} costó más o menos que ${left}?`,
    lower: "Menos",
    higher: "Más",
    // Budgets are round numbers: 8 % apart at least; more than 5× apart is too easy.
    isTooClose: (a, b) => Math.abs(a - b) / Math.max(a, b) < 0.08,
    isTooFar: (a, b) => Math.max(a, b) / Math.min(a, b) > 5,
    difference: (shown, hidden) => `${formatBoxOffice(Math.abs(shownBoxOffice(hidden) - shownBoxOffice(shown)))} ${sign(shown, hidden)}`,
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
    isFair: (film, asOf) => film.year != null && film.year <= lastYearWithCeremony(asOf),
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
  nominaciones: {
    id: "nominaciones",
    label: "Nominaciones",
    ask: "¿Tuvo más o menos nominaciones al Óscar?",
    caption: "Nominaciones al Óscar",
    valueOf: (film) => film.nominations ?? null,
    isFair: (film, asOf) => film.year != null && film.year <= lastYearWithCeremony(asOf),
    format: formatNominations,
    widest: "16 nominaciones",
    question: (left, right) => `¿${right} tuvo más o menos nominaciones al Óscar que ${left}?`,
    lower: "Menos",
    higher: "Más",
    // 14 vs 13 is a coin flip: from 5 nominations on, a gap under a fifth is too close.
    isTooClose: (a, b) => Math.abs(a - b) < Math.max(1, Math.round(Math.max(a, b) * 0.2)),
    // The real spread is 0–16 and most films hold 1–3: more than 8 apart is too easy.
    isTooFar: (a, b) => Math.abs(a - b) > 8,
    difference: (shown, hidden) => {
      const gap = Math.abs(hidden - shown);
      return `${gap} ${gap === 1 ? "nominación" : "nominaciones"} ${sign(shown, hidden)}`;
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
  actores: {
    id: "actores",
    label: "Actores",
    ask: "¿Quién ha salido en más películas?",
    caption: "Películas en cine",
    subject: "person",
    valueOf: (person) => (person.person && person.movieCount != null && person.movieCount >= 1 ? person.movieCount : null),
    format: formatMovieCount,
    widest: "199 películas",
    question: (left, right) => `¿${right} ha salido en más o menos películas que ${left}?`,
    lower: "Menos",
    higher: "Más",
    // 10 % apart and at least 3 films; more than 5× apart is too easy.
    isTooClose: (a, b) => Math.abs(a - b) < Math.max(3, Math.max(a, b) * 0.1),
    isTooFar: (a, b) => Math.max(a, b) / Math.min(a, b) > 5,
    difference: (shown, hidden) => `${formatMovieCount(Math.abs(hidden - shown))} ${sign(shown, hidden)}`,
  },
  estreno: {
    id: "estreno",
    label: "Año de estreno",
    ask: "¿Se estrenó antes o después?",
    caption: "Año de estreno",
    valueOf: (film) => (film.year != null && film.year >= GRUPO_MIN_YEAR ? film.year : null),
    format: (value) => String(value),
    widest: "2026",
    question: (left, right) => `¿${right} se estrenó antes o después que ${left}?`,
    lower: "Antes",
    higher: "Después",
    // The same year is a coin toss; more than 40 years apart is too easy.
    isTooClose: (a, b) => a === b,
    isTooFar: (a, b) => Math.abs(a - b) > 40,
    difference: (shown, hidden) => {
      const gap = Math.abs(hidden - shown);
      return `${gap} ${gap === 1 ? "año" : "años"} ${hidden > shown ? "después" : "antes"}`;
    },
    hidesYear: true,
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

export const GRUPO_MODES = ["clasico", "bote", "equipos"] as const;
export type GrupoMode = (typeof GRUPO_MODES)[number];
export const isGrupoMode = (value: unknown): value is GrupoMode => GRUPO_MODES.includes(value as GrupoMode);

export const GRUPO_TEAM_IDS = ["naranja", "azul"] as const;
export type GrupoTeamId = (typeof GRUPO_TEAM_IDS)[number];
export const isGrupoTeam = (value: unknown): value is GrupoTeamId => GRUPO_TEAM_IDS.includes(value as GrupoTeamId);
export const GRUPO_TEAM_NAMES: Record<GrupoTeamId, string> = { naranja: "Naranja", azul: "Azul" };
/** From this many players the setup suggests playing in teams. */
export const GRUPO_TEAMS_FROM = 5;

/** Seconds per play (FIL-IDEA34): 0 is «Sin tiempo». The skeleton only stores the choice. */
export const GRUPO_TIMER_OPTIONS = [0, 5, 10, 15] as const;
export type GrupoTimer = (typeof GRUPO_TIMER_OPTIONS)[number];
export const GRUPO_TIMER_DEFAULT: GrupoTimer = 10;
export const isGrupoTimer = (value: unknown): value is GrupoTimer => GRUPO_TIMER_OPTIONS.includes(value as GrupoTimer);
/** A saved partida from before the timer has no value: it plays without one. */
export const settleTimer = (value: unknown): GrupoTimer => (isGrupoTimer(value) ? value : 0);

export type GrupoSetup = {
  names: string[];
  categories: GrupoCategoryId[];
  length: GrupoLength;
  fame: GrupoFame;
  mode: GrupoMode;
  /** Seconds per play; missing means the default. */
  timer?: GrupoTimer;
  /** «Equipos»: each name's team, in the order of `names`. */
  teams?: GrupoTeamId[];
  /** Each name's monstruito, in the order of `names` (FIL-I96). */
  critters?: number[];
};

/** How many monstruitos there are to choose from (`monstruitos/critters.json`). */
export const GRUPO_CRITTERS = 30;
const isCritter = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < GRUPO_CRITTERS;

/** The first monstruito nobody has. There are more than players, so there is always one. */
export const freeCritter = (taken: readonly (number | undefined)[]) => {
  for (let index = 0; index < GRUPO_CRITTERS; index += 1) if (!taken.includes(index)) return index;
  return 0;
};

/** One monstruito per person: the chosen ones stay, the missing or unknown ones get a free one. */
export const settleCritters = (count: number, value: unknown): number[] => {
  const asked = Array.isArray(value) ? value : [];
  const kept = Array.from({ length: count }, (_, index) => (isCritter(asked[index]) ? asked[index] : undefined));
  return kept.reduce<number[]>((out, critter, index) => [...out, critter ?? freeCritter([...out, ...kept.slice(index)])], []);
};

/** Splits a list in two, alternating, so a group typed couple by couple ends up mixed. */
export const dealTeams = (count: number): GrupoTeamId[] => Array.from({ length: count }, (_, index) => GRUPO_TEAM_IDS[index % 2]!);

/**
 * The teams to play with: the given ones when each name has one and both teams have someone,
 * otherwise a fresh deal.
 */
export const settleTeams = (count: number, teams: readonly unknown[] | undefined): GrupoTeamId[] => {
  const given = (teams ?? []).slice(0, count);
  const valid = given.length === count && given.every(isGrupoTeam);
  return valid && GRUPO_TEAM_IDS.every((team) => given.includes(team)) ? (given as GrupoTeamId[]) : dealTeams(count);
};

/** Is the setup playable in its mode? «Equipos» needs at least one person per team. */
export const canStartMode = (mode: GrupoMode, players: number) => (mode === "equipos" ? players >= 2 : players >= 1);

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

/** «45 min», «1 h 30 min»: the estimate stays readable with many categories. */
export const formatMinutes = (minutes: number) => {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};

// ---------------------------------------------------------------------------
// Decks
// ---------------------------------------------------------------------------

/**
 * Version 2 of the rules (FIL-I97). A golden question is worth double: about one in this many, never
 * the first of a category nor a rebound.
 */
export const GRUPO_GOLDEN_EVERY = 7;
/** Hitting a «foto finish» (two numbers almost level) adds this much. */
export const GRUPO_PHOTO_BONUS = 2;
/** What a «Reto» moves from the loser to the winner. */
export const GRUPO_DUEL_POINTS = 3;
/** Films dealt past the ones a partida needs, so a «Cambio» does not cut a category short. */
export const GRUPO_SPARE_FILMS = 4;
/** How far ahead in the deck a «Cambio» looks for another film. */
const GRUPO_SWAP_REACH = 4;

/**
 * «Foto finish»: a pair just past the «too close» limit of its category. Told only once the answer is
 * in, so it never gives the question away.
 */
const PHOTO_FINISH: Record<GrupoCategoryId, (a: number, b: number) => boolean> = {
  taquilla: (a, b) => Math.abs(a - b) / Math.max(a, b) < 0.12,
  presupuesto: (a, b) => Math.abs(a - b) / Math.max(a, b) < 0.14,
  duracion: (a, b) => Math.abs(a - b) < 7,
  oscares: (a, b) => Math.abs(a - b) === 1 && Math.max(a, b) >= 4,
  nominaciones: (a, b) => Math.abs(a - b) <= Math.max(1, Math.round(Math.max(a, b) * 0.2)),
  imdb: (a, b) => Math.abs(a - b) < 0.45,
  actores: (a, b) => Math.abs(a - b) < Math.max(4, Math.max(a, b) * 0.15),
  estreno: (a, b) => Math.abs(a - b) === 1,
};
export const isPhotoFinish = (category: GrupoCategoryId, a: number, b: number) => a !== b && PHOTO_FINISH[category](a, b);

/** A film as the client gets it: its number is in the deck, shown only once answered. */
export type GrupoFilm = {
  id: string;
  name: string;
  /** Only when it differs from `name` (case and accents aside). */
  originalName?: string | null;
  year: number | null;
  posterPath: string | null;
  posterAmbient: string | null;
  value: number;
  /** A person (Actores): the card shows a face and never goes to Quiero ver. */
  person?: true;
};

export const filmsPerCategory = (length: GrupoLength) =>
  (GRUPO_LENGTHS[length] ?? GRUPO_FREE_ROUNDS) * GRUPO_STEPS_PER_CATEGORY + 1;

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLocaleLowerCase("es-MX");

/** The original title worth showing: null when it reads the same as the Mexican one. */
export const distinctOriginal = (name: string, original: string | null | undefined) =>
  original && original.trim() && fold(original) !== fold(name) ? original.trim() : null;

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * One category's chain: film i is shown, film i + 1 hidden. Never a film twice, never two
 * neighbours too close to call, and neighbours too far apart only when nothing better is left.
 * The same pool, category and seed always give the same chain. Shorter than `length` only when
 * the pool runs out. `avoid` (FIL-101) says which films to leave for last: it never makes the
 * chain shorter.
 */
export const buildChain = (input: {
  pool: readonly GrupoCandidate[];
  category: GrupoCategoryId;
  seed: string;
  length: number;
  minVotes: number;
  /** «Today» for `isFair`; defaults to now. */
  asOf?: Date;
  /** Films to leave for last, by id: the higher the number, the later. Missing is 0 (fresh). */
  avoid?: ReadonlyMap<string, number>;
}): GrupoFilm[] => {
  const category = GRUPO_CATEGORIES[input.category];
  const asOf = input.asOf ?? new Date();
  const playable = input.pool
    .filter(
      (film) =>
        film.posterPath != null &&
        // People carry no IMDb votes: their fame is how the pool was picked.
        (category.subject === "person" || (film.imdbVotes ?? 0) >= input.minVotes) &&
        category.valueOf(film) != null &&
        (category.isFair?.(film, asOf) ?? true),
    )
    .sort(byId);
  // A film on view (every one but the chain's last) needs a fair value below and above it in
  // the playable group; otherwise one answer is always right (0 Óscares can only be beaten up).
  const values = playable.map((film) => category.valueOf(film)!);
  const canBeShown = (film: GrupoCandidate) => {
    const value = category.valueOf(film)!;
    let lower = false;
    let higher = false;
    for (const other of values) {
      if (other === value || category.isTooClose(other, value)) continue;
      if (other < value) lower = true;
      else higher = true;
    }
    return lower && higher;
  };
  const shuffled = seededShuffle(playable, `${input.category}|${input.seed}`);
  const showableIds = new Set(shuffled.filter(canBeShown).map((film) => film.id));
  const linkFilms = (avoid: ReadonlyMap<string, number> | undefined): GrupoCandidate[] => {
    // The sort is stable, so films avoided equally keep the shuffled order.
    const freshFirst = (films: GrupoCandidate[]) => (avoid ? films.sort((a, b) => (avoid.get(a.id) ?? 0) - (avoid.get(b.id) ?? 0)) : films);
    const showable = freshFirst(shuffled.filter((film) => showableIds.has(film.id)));
    const hiddenOnly = shuffled.filter((film) => !showableIds.has(film.id));
    const out: GrupoCandidate[] = [];
    while (out.length < input.length) {
      // Only the last film may be a hidden-only one; the rest come from `showable`.
      const last = out.length === input.length - 1;
      const remaining = last ? freshFirst([...showable, ...hiddenOnly]) : showable;
      if (remaining.length === 0) break;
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
      const picked = remaining[index]!;
      const source = showableIds.has(picked.id) ? showable : hiddenOnly;
      source.splice(source.indexOf(picked), 1);
      out.push(picked);
    }
    return out;
  };
  let out = linkFilms(input.avoid);
  if (input.avoid && out.length < input.length) {
    // A small pool can dead-end sooner in the avoiding order: a full deck matters more.
    const plain = linkFilms(undefined);
    if (plain.length > out.length) out = plain;
  }
  return out.map((film) => ({
    id: film.id,
    name: film.name,
    originalName: distinctOriginal(film.name, film.originalName),
    year: film.year,
    posterPath: film.posterPath,
    posterAmbient: film.posterAmbient,
    value: category.valueOf(film)!,
    ...(film.person ? { person: true as const } : {}),
  }));
};

export type GrupoDecks = Partial<Record<GrupoCategoryId, GrupoFilm[]>>;

// ---------------------------------------------------------------------------
// Memory: what the last partidas showed (FIL-101)
// ---------------------------------------------------------------------------

/** How many partidas back a film is kept out while there are others. */
export const GRUPO_MEMORY_PARTIDAS = 5;
/** Above the longest partida possible (8 categories of 61 films). */
const GRUPO_MEMORY_FILMS = 500;
export const GRUPO_MEMORY_KEY = "filmia.grupo.vistas.v1";

/** The films each of the last partidas showed, newest first. */
export type GrupoMemory = { id: string; films: string[] }[];

const isMemoryId = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 64;

/** Memory from the browser, on either side of the wire: anything malformed is dropped. */
export const settleMemory = (value: unknown): GrupoMemory =>
  (Array.isArray(value) ? value.slice(0, GRUPO_MEMORY_PARTIDAS) : []).flatMap((entry: Partial<GrupoMemory[number]> | null) =>
    isMemoryId(entry?.id) && Array.isArray(entry.films) ? [{ id: entry.id, films: entry.films.slice(0, GRUPO_MEMORY_FILMS).filter(isMemoryId) }] : [],
  );

export const parseMemory = (raw: string | null): GrupoMemory => {
  try {
    return settleMemory(JSON.parse(raw ?? "null"));
  } catch {
    return [];
  }
};

/** Adds what a partida has shown so far. A film taken back with «Deshacer» was still seen: it stays. */
export const rememberShown = (memory: GrupoMemory, partida: Pick<GrupoState, "id" | "shown">): GrupoMemory => {
  if (partida.shown.length === 0) return memory;
  const before = memory.find((entry) => entry.id === partida.id)?.films ?? [];
  const films = [...new Set([...before, ...partida.shown])];
  return settleMemory([{ id: partida.id, films }, ...memory.filter((entry) => entry.id !== partida.id)]);
};

/** Categories with few films to choose from: they are dealt first, before others take them. */
const DEALT_FIRST: readonly GrupoCategoryId[] = ["oscares", "nominaciones"];

/**
 * Every deck of a partida. A film goes to one category only, and the ones the last partidas
 * showed wait: when a category runs out of fresh films, the oldest partida's come back first,
 * and a film already dealt tonight is the last resort.
 */
export const dealDecks = (input: {
  categories: readonly GrupoCategoryId[];
  poolOf: (category: GrupoCategoryId) => readonly GrupoCandidate[];
  seed: string;
  length: number;
  minVotes: number;
  memory?: GrupoMemory;
  asOf?: Date;
}): GrupoDecks => {
  const avoid = new Map<string, number>();
  const memory = settleMemory(input.memory);
  // Oldest first, so a film in several partidas keeps its most recent one.
  [...memory].reverse().forEach((entry, index) => {
    const rank = GRUPO_MEMORY_PARTIDAS - memory.length + index + 1;
    for (const id of entry.films) avoid.set(id, rank);
  });
  const decks: GrupoDecks = {};
  const order = [...DEALT_FIRST.filter((id) => input.categories.includes(id)), ...input.categories.filter((id) => !DEALT_FIRST.includes(id))];
  for (const category of order) {
    const deck = buildChain({ pool: input.poolOf(category), category, seed: input.seed, length: input.length, minVotes: input.minVotes, asOf: input.asOf, avoid });
    for (const film of deck) avoid.set(film.id, GRUPO_MEMORY_PARTIDAS + 1);
    decks[category] = deck;
  }
  return decks;
};

// ---------------------------------------------------------------------------
// The partida
// ---------------------------------------------------------------------------

export type GrupoPlayer = {
  id: string;
  name: string;
  /** «Equipos»: always 0, the points are the team's. */
  points: number;
  /** Hits in a row on the current turn. */
  streak: number;
  /** Longest streak of the partida: breaks ties on the podium. */
  best: number;
  /** Every hit this person answered, steals included: «mejor capitán». */
  hits: number;
  /** «Equipos» only. */
  team: GrupoTeamId | null;
  /** Their monstruito and their seat (which gives the color); absent in a partida saved before FIL-I96. */
  critter?: number;
  seat?: number;
  /** Times they risked the pot with «Sigo». */
  pushes?: number;
  /** Their wildcards, one of each per partida: true once spent (FIL-I97). */
  swapped?: boolean;
  dueled?: boolean;
  /** «Foto finish» hits. */
  photos?: number;
};

export type GrupoTeam = {
  id: GrupoTeamId;
  points: number;
  /** The last captain: the next turn goes to whoever follows them in the list. */
  captainId: string | null;
};

export type GrupoGuess = "lower" | "higher";

/**
 * intro: the category card · turn: «Le toca a…» between turns (and before a steal) · ask · reveal ·
 * end: the podium.
 */
export type GrupoPhase = "intro" | "turn" | "ask" | "reveal" | "end";

export type GrupoLast = {
  playerId: string;
  /** What was answered; null when the time ran out (FIL-I73-3). */
  guess: GrupoGuess | null;
  /** The time ran out: counts as a miss. Absent in a partida saved before the timer. */
  timedOut?: boolean;
  ok: boolean;
  /** The streak this answer made (hits) or ended (misses). */
  streak: number;
  /** What this answer was worth: +3, the pot's next step, or the whole pot on a steal. */
  worth: number;
  /** The turn's points or pot after this answer (before a miss: what it had). */
  turnPoints: number;
  /** This answer was a steal attempt (in «El bote», a rebound). */
  steal: boolean;
  /** The question was golden; the numbers were a «foto finish»; who was challenged (a player or team id). FIL-I97. */
  golden?: boolean;
  photo?: boolean;
  duel?: string;
};

/** How the last turn ended, for the «Le toca a…» screen. */
export type GrupoRecap = {
  playerId: string;
  /** banked: «Me planto» · lost: a miss with a pot (or a «Clásico» turn's points) · stolen / failed: a steal. */
  kind: "banked" | "lost" | "missed" | "stolen" | "failed";
  points: number;
  /** A dropped pot: what each of its hits was worth, so the steal shows the same ladder (FIL-I97). */
  ladder?: number[];
};

/** Moments for the podium. */
export type GrupoMoment = { playerId: string; team: GrupoTeamId | null; points: number };

/** Everything that changes; `GrupoState` adds the decks and the last snapshot. */
export type GrupoCore = {
  players: GrupoPlayer[];
  /** Index into `players`: who answers now (in «Equipos», the captain). */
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
  /** «Clásico»: points the current turn has made. «El bote» / «Equipos»: the pot at stake. */
  turnPoints: number;
  /** The next answer is a steal of this many points (0: none pending): the other team's, or in «El bote» the rebound of whoever follows. */
  steal: number;
  teams: GrupoTeam[];
  recap: GrupoRecap | null;
  /** The biggest pot anyone banked, and the biggest steal. */
  bestPot: GrupoMoment | null;
  bestSteal: GrupoMoment | null;
  /** Every film shown, in order (no repeats): «las películas de la noche». */
  shown: string[];
  sound: boolean;
  /** The biggest pot a miss dropped. */
  worstLoss?: GrupoMoment | null;
  /** One entry per answer: the stint it belonged to. With `scores`, «Así se ganó» (FIL-I96). */
  plays?: { category: GrupoCategoryId; round: number }[];
  /** Every change of a score: after how many answers, whose (player or team id) and the new total. */
  scores?: GrupoScore[];
  /** What each hit of the turn was worth, in order: the ladder on the table (FIL-I97). */
  ladder?: number[];
  /** A «Reto» on the question on screen: the player or team id challenged. */
  duel?: string | null;
  /** The «función final»: player ids from last place to first, the order turns pass in. */
  order?: string[] | null;
};

/** How the points came: a banked pot, a steal, a «Clásico» hit, a «Reto» or a correction from the settings. */
export type GrupoScoreHow = "bote" | "robo" | "acierto" | "ajuste" | "reto";
export type GrupoScore = { at: number; who: string; total: number; how: GrupoScoreHow };

export type GrupoState = GrupoCore & {
  v: 2;
  id: string;
  startedAt: string;
  mode: GrupoMode;
  /** Seconds per play, 0 = «Sin tiempo». */
  timer: GrupoTimer;
  length: GrupoLength;
  fame: GrupoFame;
  decks: GrupoDecks;
  /** The state before the last answer: «Deshacer». Null once the next film is up. */
  undo: GrupoCore | null;
  /** The rule set it started with: 2 adds rebounds, wildcards, golden films, «foto finish» and the «función final» (FIL-I97). A partida saved before them goes on as it was. */
  rules?: 2;
};

/** Whether this partida plays with the version 2 rules. */
export const hasExtras = (state: Pick<GrupoState, "rules">) => state.rules === 2;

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
  steal: state.steal,
  teams: state.teams.map((team) => ({ ...team })),
  recap: state.recap ? { ...state.recap } : null,
  bestPot: state.bestPot ? { ...state.bestPot } : null,
  bestSteal: state.bestSteal ? { ...state.bestSteal } : null,
  shown: [...state.shown],
  sound: state.sound,
  worstLoss: state.worstLoss ? { ...state.worstLoss } : null,
  plays: [...(state.plays ?? [])],
  scores: [...(state.scores ?? [])],
  ladder: [...(state.ladder ?? [])],
  duel: state.duel ?? null,
  order: state.order ? [...state.order] : null,
});

let idCounter = 0;
/** Player ids only need to be unique within one partida. */
export const newPlayerId = () => {
  idCounter += 1;
  return `j${Date.now().toString(36)}${idCounter.toString(36)}`;
};

const newPlayer = (name: string, team: GrupoTeamId | null, critter: number, seatNumber: number): GrupoPlayer => ({
  id: newPlayerId(),
  name,
  points: 0,
  streak: 0,
  best: 0,
  hits: 0,
  team,
  critter,
  seat: seatNumber,
  pushes: 0,
  swapped: false,
  dueled: false,
  photos: 0,
});

/** A player's monstruito and seat; one saved before FIL-I96 gets them from their place in the list. */
export const critterOf = (players: readonly GrupoPlayer[], player: GrupoPlayer) => player.critter ?? Math.max(0, players.indexOf(player)) % GRUPO_CRITTERS;
export const seatOf = (players: readonly GrupoPlayer[], player: GrupoPlayer) => player.seat ?? Math.max(0, players.indexOf(player));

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

/** «El bote» and «Equipos» play for a pot; «Clásico» scores each hit at once. */
export const playsForPot = (mode: GrupoMode) => mode !== "clasico";

const roundsOf = (state: Pick<GrupoState, "length">) => GRUPO_LENGTHS[state.length] ?? GRUPO_FREE_ROUNDS;

/** A night of more than one category ends with a «función final». */
export const hasFinal = (state: Pick<GrupoState, "rules" | "length" | "categories">) => hasExtras(state) && roundsOf(state) * state.categories.length > 1;

/** The «función final»: the last category of the last round is worth double (only when the night has more than one). */
export const isFinal = (state: Pick<GrupoState, "rules" | "length" | "categories" | "categoryIndex" | "round">) =>
  hasFinal(state) && state.round === roundsOf(state) && state.categoryIndex === state.categories.length - 1;

/**
 * A golden question, worth double: the one on screen, or the one `ahead` of it in this category (the
 * table shows it coming, to tempt whoever could stop). The same partida always gilds the same ones.
 */
export const isGolden = (state: GrupoState, ahead = 0) => {
  if (!hasExtras(state) || (ahead === 0 && state.steal > 0)) return false;
  const step = state.step + ahead;
  if (step <= 0 || step >= GRUPO_STEPS_PER_CATEGORY) return false;
  const category = currentCategory(state);
  return hashSeed(`${state.id}:dorada:${category}:${(state.cursor[category] ?? 0) + ahead}`) % GRUPO_GOLDEN_EVERY === 0;
};

/** What multiplies a hit on the question on screen (or the one `ahead`): ×2 golden, ×2 in the «función final». */
export const multiplierOf = (state: GrupoState, ahead = 0) => (isFinal(state) ? 2 : 1) * (isGolden(state, ahead) ? 2 : 1);

/**
 * What the next answer is worth: +3, the pot's next step (streak + 1), each times its multiplier, or the
 * whole pot on a steal. A «foto finish» adds its bonus on top, once the answer is in.
 */
export const nextWorth = (state: GrupoState) => {
  if (state.steal > 0) return state.steal;
  const base = playsForPot(state.mode) ? (state.players[state.turn]?.streak ?? 0) + 1 : GRUPO_POINTS_PER_HIT;
  return base * multiplierOf(state);
};

/** A team's people, in list order. */
export const teamMembers = (state: Pick<GrupoCore, "players">, team: GrupoTeamId) => state.players.filter((player) => player.team === team);

/** «con Ana y Beto»: the other people on `playerId`'s team, or null when they play alone or without teams. */
export const matesLine = (state: Pick<GrupoCore, "players">, playerId: string): string | null => {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player?.team) return null;
  const mates = teamMembers(state, player.team)
    .filter((member) => member.id !== playerId)
    .map((member) => member.name);
  if (mates.length === 0) return null;
  const last = mates.pop()!;
  return `con ${mates.length ? `${mates.join(", ")} y ${last}` : last}`;
};

export const teamOf = (state: Pick<GrupoCore, "players" | "turn">): GrupoTeamId | null => state.players[state.turn]?.team ?? null;

const otherTeam = (team: GrupoTeamId): GrupoTeamId => (team === "naranja" ? "azul" : "naranja");

/** The next captain of `team`: whoever follows its last one in the list (the first, the first time). */
const nextCaptainIndex = (state: GrupoCore, team: GrupoTeamId) => {
  const members = teamMembers(state, team);
  if (members.length === 0) return -1;
  const lastId = state.teams.find((each) => each.id === team)?.captainId;
  const at = members.findIndex((member) => member.id === lastId);
  const next = members[(at + 1) % members.length]!;
  return state.players.findIndex((player) => player.id === next.id);
};

/** `turn` becomes player `index`; in «Equipos» they are now their team's captain. */
const seat = <T extends GrupoCore>(state: T, index: number): T => {
  const player = state.players[index];
  if (!player) return state;
  return {
    ...state,
    turn: index,
    teams: player.team ? state.teams.map((team) => (team.id === player.team ? { ...team, captainId: player.id } : team)) : state.teams,
  };
};

/** Who plays after the current turn: the next in the list, or the other team's next captain. */
const passTurn = <T extends GrupoCore & { mode: GrupoMode }>(state: T, toTeam?: GrupoTeamId): T => {
  if (state.players.length === 0) return state;
  if (state.mode === "equipos") {
    const team = toTeam ?? otherTeam(teamOf(state) ?? "azul");
    const index = nextCaptainIndex(state, team);
    // A team left without people: the other one keeps playing.
    return seat(state, index >= 0 ? index : nextCaptainIndex(state, otherTeam(team)));
  }
  // The «función final» goes from last place to first (whoever joined later follows the list).
  const order = state.order ?? [];
  const at = order.indexOf(state.players[state.turn]?.id ?? "");
  for (let step = 1; step <= order.length; step += 1) {
    const index = state.players.findIndex((player) => player.id === order[(at + step) % order.length]);
    if (index >= 0) return { ...state, turn: index };
  }
  return { ...state, turn: (state.turn + 1) % state.players.length };
};

/** Whoever plays after the one playing now (the next in the list or in the final's order; the other team's next captain). */
export const nextPlayer = (state: GrupoState): GrupoPlayer | null => state.players[passTurn(state).turn] ?? null;

/** A pot dropped by a miss can be taken by whoever follows: the other team, or in «El bote» (version 2) the next person. */
export const rebounds = (state: Pick<GrupoState, "mode" | "rules" | "players">) =>
  state.mode === "equipos" || (state.mode === "bote" && hasExtras(state) && state.players.length > 1);

/** The answer on screen closes its category and the «función final» comes next: the pot in play is banked there. */
export const finalComesNext = (state: GrupoState) => {
  if (isFinal(state) || state.step + 1 < GRUPO_STEPS_PER_CATEGORY) return false;
  const wraps = state.categoryIndex + 1 >= state.categories.length;
  return isFinal({ ...state, categoryIndex: wraps ? 0 : state.categoryIndex + 1, round: state.round + (wraps ? 1 : 0) });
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
  const mode = isGrupoMode(input.setup.mode) ? input.setup.mode : "clasico";
  if (!canStartMode(mode, names.length)) throw new Error("Para jugar por equipos hacen falta dos personas.");
  const teams = mode === "equipos" ? settleTeams(names.length, input.setup.teams) : null;
  const critters = settleCritters(names.length, input.setup.critters);
  const players = names.map((name, index) => newPlayer(name, teams?.[index] ?? null, critters[index]!, index));
  const base: GrupoState = {
    v: 2,
    id: input.id,
    startedAt: (input.now ?? new Date()).toISOString(),
    mode,
    timer: input.setup.timer === undefined ? GRUPO_TIMER_DEFAULT : settleTimer(input.setup.timer),
    length: input.setup.length,
    fame: input.setup.fame,
    decks: input.decks,
    undo: null,
    players,
    turn: 0,
    categories,
    categoryIndex: 0,
    round: 1,
    step: 0,
    cursor: Object.fromEntries(categories.map((category) => [category, 0])),
    phase: "intro",
    last: null,
    turnPoints: 0,
    steal: 0,
    teams: mode === "equipos" ? GRUPO_TEAM_IDS.map((id) => ({ id, points: 0, captainId: null })) : [],
    recap: null,
    bestPot: null,
    bestSteal: null,
    shown: [],
    sound: true,
    worstLoss: null,
    plays: [],
    scores: [],
    ladder: [],
    duel: null,
    order: null,
    rules: 2,
  };
  // «Equipos»: the team of the first name starts, with that person as captain.
  return mode === "equipos" ? seat(base, 0) : base;
};

export type GrupoAction =
  | { type: "begin" }
  | { type: "start-turn" }
  | { type: "answer"; guess: GrupoGuess }
  | { type: "timeout" }
  | { type: "next" }
  | { type: "bank" }
  /** «Cambio»: another hidden film. «Reto»: the answer on screen is also a bet against a rival. */
  | { type: "swap" }
  | { type: "duel"; rivalId: string }
  | { type: "undo" }
  | { type: "adjust"; playerId: string; delta: number }
  | { type: "give-turn"; playerId: string }
  | { type: "add-player"; name: string }
  | { type: "set-critter"; playerId: string; critter: number }
  | { type: "remove-player"; playerId: string }
  | { type: "move-player"; playerId: string; by: -1 | 1 }
  | { type: "skip-category" }
  | { type: "restart" }
  | { type: "finish" }
  | { type: "sound"; on: boolean }
  | { type: "timer"; seconds: number };

/** Adds `points` to whoever owns them: the player, or their team. */
const award = <T extends GrupoCore>(state: T, playerId: string, points: number): T => {
  const player = state.players.find((each) => each.id === playerId);
  if (!player || points === 0) return state;
  if (player.team) return { ...state, teams: state.teams.map((team) => (team.id === player.team ? { ...team, points: Math.max(0, team.points + points) } : team)) };
  return { ...state, players: state.players.map((each) => (each.id === playerId ? { ...each, points: Math.max(0, each.points + points) } : each)) };
};

const bigger = (current: GrupoMoment | null, candidate: GrupoMoment) => (current == null || candidate.points > current.points ? candidate : current);

/** The pot of the turn becomes points (the partida ending counts as stopping). */
const bankPot = <T extends GrupoCore & { mode: GrupoMode }>(state: T): T => {
  const player = state.players[state.turn];
  if (!player || !playsForPot(state.mode) || state.turnPoints <= 0 || state.steal > 0) return state;
  const banked = award(state, player.id, state.turnPoints);
  return { ...banked, bestPot: bigger(state.bestPot, { playerId: player.id, team: player.team, points: state.turnPoints }) };
};

const endPartida = (state: GrupoState): GrupoState => ({ ...bankPot(state), turnPoints: 0, steal: 0, undo: null, phase: "end", ladder: [], duel: null });

/**
 * The «función final» begins: the pot in play is banked and the turn goes to whoever is last, then up
 * the standings (in «Equipos», the team behind starts). A rebound still pending is answered first.
 */
const enterFinal = (state: GrupoState): GrupoState => {
  if (!isFinal(state) || state.order) return state;
  const pot = state.steal > 0 ? 0 : state.turnPoints;
  const playing = state.players[state.turn];
  const settled =
    state.steal > 0
      ? state
      : closeTurn({ ...bankPot(state), recap: pot > 0 && playing && playsForPot(state.mode) ? { playerId: playing.id, kind: "banked" as const, points: pot } : state.recap });
  if (state.mode === "equipos") {
    const [first, second] = settled.teams;
    const behind = first && second && first.points !== second.points ? (first.points < second.points ? first.id : second.id) : null;
    const index = behind && settled.steal === 0 && behind !== teamOf(settled) ? nextCaptainIndex(settled, behind) : -1;
    return { ...(index >= 0 ? seat(settled, index) : settled), order: [] };
  }
  const order = settled.players
    .map((player, index) => ({ player, index }))
    .sort((a, b) => a.player.points - b.player.points || a.player.best - b.player.best || a.index - b.index)
    .map(({ player }) => player.id);
  if (settled.steal > 0) return { ...settled, order };
  return { ...settled, order, turn: Math.max(0, settled.players.findIndex((player) => player.id === order[0])) };
};

/** Moves to the next category card (or the podium when the rounds are over or the decks ran out). */
const toNextCategory = (state: GrupoState): GrupoState => {
  let categoryIndex = state.categoryIndex + 1;
  let round = state.round;
  if (categoryIndex >= state.categories.length) {
    categoryIndex = 0;
    round += 1;
  }
  const next = { ...state, categoryIndex, round, step: 0 };
  if (round > roundsOf(state) || !hasPairsLeft(next)) return endPartida({ ...next, round: state.round, categoryIndex: state.categoryIndex });
  // A category whose deck ran out is skipped.
  if (currentPair(next) == null) return toNextCategory(next);
  return enterFinal({ ...next, phase: "intro", duel: null });
};

const hasPairsLeft = (state: GrupoState) =>
  state.categories.some((category) => (state.cursor[category] ?? 0) + 1 < (state.decks[category]?.length ?? 0));

/**
 * The film on screen is done: the revealed one becomes the shown one. Then the category card, the
 * «Le toca a…» screen (when the turn changed hands) or straight to the next question.
 */
const advance = (state: GrupoState, handedOver: boolean): GrupoState => {
  const category = currentCategory(state);
  const cursor = { ...state.cursor, [category]: (state.cursor[category] ?? 0) + 1 };
  const base: GrupoState = { ...state, undo: null, cursor, step: state.step + 1, last: null, duel: null };
  if (base.step >= GRUPO_STEPS_PER_CATEGORY || currentPair(base) == null) return toNextCategory(base);
  if (handedOver && base.players.length > 1) return { ...base, phase: "turn" };
  return { ...base, phase: "ask", shown: markShown([...base.shown], currentPair(base)![1].id) };
};

/** Ends the turn of whoever is answering: their streak goes back to zero, the pot empties. */
const closeTurn = <T extends GrupoCore>(state: T): T => ({
  ...state,
  turnPoints: 0,
  ladder: [],
  players: state.players.map((player, index) => (index === state.turn ? { ...player, streak: 0 } : player)),
});

const toAsk = (state: GrupoState): GrupoState => {
  const pair = currentPair(state);
  if (!pair) return toNextCategory(state);
  return { ...state, phase: "ask", shown: markShown([...state.shown], pair[0].id, pair[1].id) };
};

/** One play resolved: an answer, or `null` when the time ran out (a miss). Only while a question is up. */
const answerPlay = (state: GrupoState, guess: GrupoGuess | null): GrupoState => {
  if (state.phase !== "ask") return state;
  const pair = currentPair(state);
  const player = state.players[state.turn];
  if (!pair || !player) return state;
  const [left, right] = pair;
  const truth: GrupoGuess = right.value > left.value ? "higher" : "lower";
  const ok = guess !== null && truth === guess;
  const stealing = state.steal > 0;
  const golden = isGolden(state);
  const photo = hasExtras(state) && !stealing && isPhotoFinish(currentCategory(state), left.value, right.value);
  const worth = nextWorth(state) + (photo && ok ? GRUPO_PHOTO_BONUS : 0);
  const streak = stealing ? player.streak : ok ? player.streak + 1 : player.streak;
  let next: GrupoState = {
    ...state,
    undo: coreOf(state),
    phase: "reveal",
    players: state.players.map((each) =>
      each.id !== player.id
        ? each
        : ok
          ? { ...each, streak, best: Math.max(each.best, streak), hits: each.hits + 1, ...(photo ? { photos: (each.photos ?? 0) + 1 } : {}) }
          : each,
    ),
  };
  let turnPoints = state.turnPoints;
  let ladder = state.ladder ?? [];
  if (stealing) {
    if (ok) {
      next = award(next, player.id, worth);
      next = { ...next, bestSteal: bigger(state.bestSteal, { playerId: player.id, team: player.team, points: worth }) };
    }
  } else if (ok) {
    turnPoints += worth;
    ladder = [...ladder, worth];
    // «Clásico» scores at once; a pot waits for «Me planto».
    if (!playsForPot(state.mode)) next = award(next, player.id, worth);
  }
  // A «Reto»: whoever was right takes the points from the other.
  const rival = stealing ? null : duelRival(state);
  if (rival) next = settleDuel(next, player.team ?? player.id, rival, ok);
  return {
    ...next,
    turnPoints,
    ladder,
    plays: [...(state.plays ?? []), { category: currentCategory(state), round: state.round }],
    last: {
      playerId: player.id,
      guess,
      ...(guess === null ? { timedOut: true } : {}),
      ok,
      streak,
      worth,
      turnPoints: stealing ? state.steal : turnPoints,
      steal: stealing,
      ...(golden ? { golden } : {}),
      ...(photo ? { photo } : {}),
      ...(rival ? { duel: rival } : {}),
    },
  };
};

/** The player or team id challenged on the question on screen, while it still plays. */
const duelRival = (state: GrupoState): string | null => {
  const rival = state.duel;
  if (!rival) return null;
  return scoreHolders(state).some((holder) => holder.id === rival) ? rival : null;
};

/** A «Reto» settled between two score holders: the winner gets its points, the loser gives what they have of them. */
const settleDuel = (state: GrupoState, challenger: string, rival: string, won: boolean): GrupoState => {
  const [winner, loser] = won ? [challenger, rival] : [rival, challenger];
  const move = <T extends { id: string; points: number }>(holder: T): T =>
    holder.id === winner
      ? { ...holder, points: holder.points + GRUPO_DUEL_POINTS }
      : holder.id === loser
        ? { ...holder, points: Math.max(0, holder.points - GRUPO_DUEL_POINTS) }
        : holder;
  return state.teams.length > 0 ? { ...state, teams: state.teams.map(move) } : { ...state, players: state.players.map(move) };
};

/** Where a «Cambio» would take the hidden film from: the deck index of the next one that makes a fair pair, or -1. */
const swapTarget = (state: GrupoState) => {
  const category = currentCategory(state);
  const deck = state.decks[category] ?? [];
  const at = state.cursor[category] ?? 0;
  const shown = deck[at];
  if (!shown) return -1;
  const rules = GRUPO_CATEGORIES[category];
  return deck.findIndex(
    (film, index) => index > at + 1 && index <= at + 1 + GRUPO_SWAP_REACH && film.value !== shown.value && !rules.isTooClose(shown.value, film.value),
  );
};

/** The wildcards are for your own question: never on a rebound or a steal. */
const wildcardsOpen = (state: GrupoState) => hasExtras(state) && state.phase === "ask" && state.steal === 0;

/** Whoever answers can still change the hidden film. */
export const canSwap = (state: GrupoState) => wildcardsOpen(state) && !state.players[state.turn]?.swapped && swapTarget(state) >= 0;

/** Who the one answering may challenge: everyone else, or in «Equipos» the other team. Empty once spent or while one is on. */
export const duelRivals = (state: GrupoState): { id: string; name: string }[] => {
  const player = state.players[state.turn];
  if (!wildcardsOpen(state) || !player || player.dueled || state.duel) return [];
  if (player.team) {
    const other = otherTeam(player.team);
    return teamMembers(state, other).length > 0 ? [{ id: other, name: GRUPO_TEAM_NAMES[other] }] : [];
  }
  return state.players.filter((each) => each.id !== player.id).map((each) => ({ id: each.id, name: each.name }));
};

/** Who holds points: the players, or the teams in «Equipos». */
export const scoreHolders = (state: Pick<GrupoCore, "players" | "teams">): { id: string; points: number }[] => (state.teams.length > 0 ? state.teams : state.players);

/** The partida's only writer: every change of a score is also written down for «Así se ganó». */
export const grupoReducer = (state: GrupoState, action: GrupoAction): GrupoState => {
  const next = reduce(state, action);
  // «Deshacer» and «Reiniciar» bring their own history.
  if (next === state || action.type === "undo" || action.type === "restart") return next;
  const before = new Map(scoreHolders(state).map((holder) => [holder.id, holder.points]));
  const changed = scoreHolders(next).filter((holder) => (before.get(holder.id) ?? 0) !== holder.points);
  if (changed.length === 0) return next;
  const at = (next.plays ?? []).length;
  // A «Reto» moves points on an answer too: the rival's always, the challenger's unless a «Clásico» hit scored with it.
  const byDuel = (who: string) => next.last?.duel != null && (who === next.last.duel || playsForPot(state.mode) || !next.last.ok);
  const how = (who: string): GrupoScoreHow =>
    action.type === "adjust" ? "ajuste" : action.type !== "answer" && action.type !== "timeout" ? "bote" : state.steal > 0 ? "robo" : byDuel(who) ? "reto" : "acierto";
  return { ...next, scores: [...(next.scores ?? []), ...changed.map((holder) => ({ at, who: holder.id, total: holder.points, how: how(holder.id) }))] };
};

/** Unknown or out-of-phase actions return the same state. */
const reduce = (state: GrupoState, action: GrupoAction): GrupoState => {
  switch (action.type) {
    case "begin": {
      if (state.phase !== "intro") return state;
      return toAsk(state);
    }
    case "start-turn": {
      if (state.phase !== "turn") return state;
      return toAsk(state);
    }
    case "answer":
      return answerPlay(state, action.guess);
    case "timeout":
      // A clock of 0 is «Sin tiempo». An answer that landed first already left «ask», so a late zero
      // (or a second one) changes nothing: the play is never counted twice.
      return state.timer > 0 ? answerPlay(state, null) : state;
    case "next": {
      if (state.phase !== "reveal" || !state.last) return state;
      const { ok, steal, playerId } = state.last;
      // A steal, won or lost, ends; the stealing team then plays its own turn with a new captain.
      // A rebound in «El bote»: the same person goes straight on with their own turn.
      if (steal) {
        const team = teamOf(state);
        const recap: GrupoRecap = { playerId, kind: ok ? "stolen" : "failed", points: state.steal };
        const done = closeTurn({ ...state, steal: 0, recap });
        if (state.mode !== "equipos") return advance(done, false);
        return advance(passTurn(done, team ?? undefined), true);
      }
      // A hit: the same person goes on (in a pot mode, «Sigo»).
      if (ok) {
        if (!playsForPot(state.mode)) return advance(state, false);
        const players = state.players.map((each) => (each.id === playerId ? { ...each, pushes: (each.pushes ?? 0) + 1 } : each));
        return advance({ ...state, players }, false);
      }
      // A miss. A pot at stake can be stolen: by the other team, or in «El bote» by whoever follows (the rebound).
      const pot = state.turnPoints;
      const lost = pot > 0 && playsForPot(state.mode);
      const worstLoss = lost ? bigger(state.worstLoss ?? null, { playerId, team: teamOf(state), points: pot }) : (state.worstLoss ?? null);
      const dropped = lost && state.ladder?.length ? { ladder: [...state.ladder] } : {};
      const closed = closeTurn({ ...state, worstLoss, recap: { playerId, kind: lost ? "lost" : "missed", points: pot, ...dropped } });
      if (rebounds(state) && pot > 0) return advance({ ...passTurn(closed), steal: pot }, true);
      return advance(passTurn(closed), true);
    }
    case "bank": {
      if (state.phase !== "reveal" || !state.last?.ok || state.last.steal || !playsForPot(state.mode)) return state;
      const recap: GrupoRecap = { playerId: state.last.playerId, kind: "banked", points: state.turnPoints };
      return advance(passTurn(closeTurn({ ...bankPot(state), recap })), true);
    }
    case "swap": {
      const player = state.players[state.turn];
      const pick = swapTarget(state);
      if (!player || !canSwap(state) || pick < 0) return state;
      const category = currentCategory(state);
      const deck = state.decks[category]!;
      const at = state.cursor[category] ?? 0;
      // The hidden film leaves the deck, with any in between that would make an unfair pair.
      return {
        ...state,
        decks: { ...state.decks, [category]: [...deck.slice(0, at + 1), ...deck.slice(pick)] },
        shown: markShown([...state.shown], deck[pick]!.id),
        players: state.players.map((each) => (each.id === player.id ? { ...each, swapped: true } : each)),
      };
    }
    case "duel": {
      const player = state.players[state.turn];
      const rivals = duelRivals(state);
      const rival = player?.team ? rivals[0] : rivals.find((each) => each.id === action.rivalId);
      if (!player || !rival) return state;
      return { ...state, duel: rival.id, players: state.players.map((each) => (each.id === player.id ? { ...each, dueled: true } : each)) };
    }
    case "undo": {
      if (state.phase !== "reveal" || !state.undo) return state;
      return { ...state, ...state.undo, sound: state.sound, undo: null };
    }
    case "adjust": {
      if (!Number.isFinite(action.delta) || action.delta === 0) return state;
      return award(state, action.playerId, Math.trunc(action.delta));
    }
    case "give-turn": {
      const index = state.players.findIndex((player) => player.id === action.playerId);
      if (index < 0 || index === state.turn || state.phase === "reveal") return state;
      // A pending steal stays with a teammate who takes it over (handing it to the team that
      // missed would let them steal back their own pot); an unbanked pot is lost.
      // A rebound stays with anyone but whoever just lost that pot.
      const target = state.players[index]!;
      const keepsSteal = state.steal > 0 && (state.mode === "equipos" ? target.team === teamOf(state) : target.id !== state.recap?.playerId);
      return seat(closeTurn({ ...state, steal: keepsSteal ? state.steal : 0, duel: null }), index);
    }
    case "add-player": {
      const [name] = splitNames(action.name, state.players.map((player) => player.name));
      if (!name || state.players.length >= GRUPO_MAX_PLAYERS) return state;
      // «Equipos»: to the smaller team (Naranja on a tie).
      const team =
        state.mode === "equipos" ? (teamMembers(state, "azul").length < teamMembers(state, "naranja").length ? "azul" : "naranja") : null;
      const critter = freeCritter(state.players.map((player) => critterOf(state.players, player)));
      const seatNumber = 1 + Math.max(...state.players.map((player) => seatOf(state.players, player)));
      const joined = newPlayer(name, team, critter, seatNumber);
      return { ...state, players: [...state.players, joined], order: state.order?.length ? [...state.order, joined.id] : (state.order ?? null) };
    }
    case "set-critter": {
      if (!isCritter(action.critter)) return state;
      return { ...state, players: state.players.map((player) => (player.id === action.playerId ? { ...player, critter: action.critter } : player)) };
    }
    case "remove-player": {
      const index = state.players.findIndex((player) => player.id === action.playerId);
      if (index < 0 || state.players.length <= 1 || state.phase === "reveal") return state;
      const gone = state.players[index]!;
      // «Equipos»: a team never loses its last person.
      if (gone.team && teamMembers(state, gone.team).length <= 1) return state;
      const players = state.players.filter((player) => player.id !== action.playerId);
      // A team whose last captain leaves goes on from the teammate listed before them.
      const mates = gone.team ? teamMembers(state, gone.team) : [];
      const before = mates[(mates.findIndex((mate) => mate.id === gone.id) + mates.length - 1) % Math.max(1, mates.length)];
      const teams = state.teams.map((team) => (team.captainId === gone.id ? { ...team, captainId: before && before.id !== gone.id ? before.id : null } : team));
      const duel = state.duel === gone.id ? null : (state.duel ?? null);
      // A rebound of the pot they just lost leaves with them.
      const steal = state.mode !== "equipos" && state.recap?.playerId === gone.id ? 0 : state.steal;
      if (index !== state.turn) return { ...state, players, teams, duel, steal, turn: index < state.turn ? state.turn - 1 : state.turn };
      // Removing the one playing hands the turn on (a team's next captain; in a list, whoever came next).
      // Their rebound goes with them: whoever comes next may be the one who lost that pot.
      const removed: GrupoState = { ...state, players, teams, turnPoints: 0, ladder: [], duel: null, steal: state.mode === "equipos" ? state.steal : 0, turn: index % players.length };
      if (state.mode !== "equipos") return removed;
      const team = gone.team!;
      const captain = nextCaptainIndex(removed, team);
      return seat(removed, captain >= 0 ? captain : 0);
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
      // A pending reveal is settled first («Sigo» on a hit), so the answer counts and nothing is shown twice.
      const settled = state.phase === "reveal" ? reduce(state, { type: "next" }) : state;
      if (settled.phase === "end" || settled.categoryIndex !== state.categoryIndex || settled.round !== state.round) {
        return settled.phase === "intro" || settled.phase === "end" ? { ...settled, undo: null } : settled;
      }
      const category = currentCategory(settled);
      // The shown film of the stint stays unused; move past the one already revealed on screen.
      const onScreen = settled.phase === "ask";
      const moved = onScreen ? { ...settled.cursor, [category]: (settled.cursor[category] ?? 0) + 1 } : settled.cursor;
      return toNextCategory({ ...settled, cursor: moved, undo: null, last: null, duel: null });
    }
    case "restart": {
      // The decks go on where they were, so the new partida never asks a pair of the night again:
      // a film on screen now (or when «Terminar» stopped the partida) becomes the next shown one.
      const category = currentCategory(state);
      const pair = currentPair(state);
      const onScreen = pair != null && state.shown.includes(pair[1].id);
      const cursor = onScreen ? { ...state.cursor, [category]: (state.cursor[category] ?? 0) + 1 } : state.cursor;
      const fresh: GrupoState = {
        ...state,
        cursor,
        undo: null,
        players: state.players.map((player) => ({ ...player, points: 0, streak: 0, best: 0, hits: 0, pushes: 0, swapped: false, dueled: false, photos: 0 })),
        teams: state.teams.map((team) => ({ ...team, points: 0, captainId: null })),
        turn: 0,
        categoryIndex: 0,
        round: 1,
        step: 0,
        last: null,
        turnPoints: 0,
        steal: 0,
        recap: null,
        bestPot: null,
        bestSteal: null,
        worstLoss: null,
        plays: [],
        scores: [],
        ladder: [],
        duel: null,
        order: null,
      };
      const seated = state.mode === "equipos" ? seat(fresh, 0) : fresh;
      return { ...seated, phase: hasPairsLeft(fresh) ? "intro" : "end" };
    }
    case "finish":
      if (state.phase === "end") return state;
      // A hit on screen counts before stopping.
      return endPartida(state.phase === "reveal" && state.last?.ok && !state.last.steal ? state : state.phase === "reveal" ? closeTurn(state) : state);
    case "sound":
      return { ...state, sound: action.on };
    case "timer":
      return isGrupoTimer(action.seconds) ? { ...state, timer: action.seconds } : state;
    default:
      return state;
  }
};

/**
 * Final order: points, then the longest streak; list order only sorts within a tie. Players equal on
 * both share their place (1, 2, 2, 4), so nobody loses a place for where they were typed (FIL-76).
 */
export const podium = (players: readonly GrupoPlayer[]) => {
  const sorted = players
    .map((player, index) => ({ player, index }))
    .sort((a, b) => b.player.points - a.player.points || b.player.best - a.player.best || a.index - b.index)
    .map(({ player }) => player);
  return sorted.map((player) => ({
    ...player,
    rank: 1 + sorted.findIndex((other) => other.points === player.points && other.best === player.best),
  }));
};

/** The line under «Empate a N» when the first place is shared: the streak only when there was one (FIL-78). */
export const sharedFirstLine = (best: number) =>
  best > 0 ? `Mismos puntos y misma racha, de ${best}: comparten el primer lugar.` : "Mismos puntos: comparten el primer lugar.";

/** «Equipos»: the teams by points (Naranja first on a tie), with their people. */
export const teamPodium = (state: Pick<GrupoCore, "players" | "teams">) =>
  [...state.teams]
    .sort((a, b) => b.points - a.points || GRUPO_TEAM_IDS.indexOf(a.id) - GRUPO_TEAM_IDS.indexOf(b.id))
    .map((team, rank) => ({ ...team, name: GRUPO_TEAM_NAMES[team.id], rank: rank + 1, members: teamMembers(state, team.id) }));

/** Whoever answered the most hits (ties: the earlier in the list), if anyone hit at all. */
export const bestAnswerer = (players: readonly GrupoPlayer[]) => {
  const best = players.reduce<GrupoPlayer | null>((top, player) => (player.hits > (top?.hits ?? 0) ? player : top), null);
  return best;
};

/** The films of the night, in the order they appeared, with their numbers. */
export const filmsOfTheNight = (state: GrupoState): GrupoFilm[] => {
  const all = new Map<string, GrupoFilm>();
  for (const deck of Object.values(state.decks)) for (const film of deck ?? []) all.set(film.id, film);
  return state.shown.flatMap((id) => {
    const film = all.get(id);
    return film && !film.person ? [film] : [];
  });
};

/** A stored partida, if it is one this version can play; anything else (FIL-I70's v1 included) is dropped. */
export const parseStoredPartida = (raw: string | null): GrupoState | null => {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<GrupoState>;
    if (
      value?.v !== 2 ||
      typeof value.id !== "string" ||
      !isGrupoMode(value.mode) ||
      !Array.isArray(value.players) ||
      value.players.length === 0 ||
      !Array.isArray(value.teams) ||
      !Array.isArray(value.categories) ||
      value.categories.length === 0 ||
      !value.categories.every(isGrupoCategory) ||
      typeof value.decks !== "object" ||
      value.decks == null ||
      !["intro", "turn", "ask", "reveal", "end"].includes(value.phase as string) ||
      typeof value.turn !== "number" ||
      value.turn < 0 ||
      value.turn >= value.players.length ||
      typeof value.steal !== "number" ||
      typeof value.categoryIndex !== "number" ||
      value.categories[value.categoryIndex] == null
    ) {
      return null;
    }
    return { ...(value as GrupoState), timer: settleTimer(value.timer) };
  } catch {
    return null;
  }
};
