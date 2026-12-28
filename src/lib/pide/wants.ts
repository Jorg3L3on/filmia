import type { TitleKind } from "@/db/enums";

/**
 * FIL-157 · what a request says about length and genre, read by Filmia itself: «una comedia corta
 * para hoy» is a comedy of at most 90 minutes. Claude is told, and every title it proposes is
 * checked against it before it is shown. Only what is said plainly is read; anything doubtful
 * («no tan corta», a genre inside a «sin…») sets no limit and is left to Claude.
 */

/** «Corta» without a number, as the idea on the page says it: «menos de hora y media». */
export const SHORT_MINUTES = 90;
/** «Más corta» while refining: shorter than what is there, not necessarily short. */
export const SHORTER_MINUTES = 110;

type Genre = {
  /** As Claude reads it. */
  name: string;
  words: RegExp;
  /** TMDB genre ids that count as it. `series` is null where TMDB has no such genre for series. */
  movie: readonly number[];
  series: readonly number[] | null;
};

const COMEDY = 35;
const DRAMA = 18;

const GENRES: readonly Genre[] = [
  { name: "comedia", words: /\bcomedias?\b|\b(?:para|hagan?|hacer(?:me|nos)?) reir\b|\breir(?:me|nos)\b/, movie: [COMEDY], series: [COMEDY] },
  { name: "terror", words: /\bterror\b|\bhorror\b|\bde miedo\b/, movie: [27], series: null },
  { name: "suspenso", words: /\bsuspenso\b|\bthrillers?\b|\bmisterio\b/, movie: [53, 9648, 80], series: [9648, 80] },
  { name: "policiaca", words: /\bpolicia[cl]as?\b|\bpolicial(?:es)?\b|\bde (?:crimen|crimenes|detectives)\b/, movie: [80, 9648, 53], series: [80, 9648] },
  { name: "acción", words: /\baccion\b/, movie: [28], series: [10759] },
  { name: "aventura", words: /\bde aventuras?\b/, movie: [12], series: [10759] },
  { name: "ciencia ficción", words: /\bciencia ficcion\b|\bsci-?fi\b/, movie: [878], series: [10765] },
  { name: "fantasía", words: /\bde fantasia\b/, movie: [14], series: [10765] },
  { name: "animación", words: /\banimacion\b|\banimad[ao]s?\b|\banime\b/, movie: [16], series: [16] },
  { name: "documental", words: /\bdocumental(?:es)?\b/, movie: [99], series: [99] },
  { name: "romance", words: /\bromantic[ao]s?\b|\bromance\b|\bde amor\b/, movie: [10749], series: null },
  { name: "drama", words: /\bdramas?\b|\bdramatic[ao]s?\b/, movie: [DRAMA], series: [DRAMA] },
  { name: "western", words: /\bwesterns?\b|\bde vaqueros\b/, movie: [37], series: [37] },
  { name: "guerra", words: /\bde guerra\b|\bbelic[ao]s?\b/, movie: [10752], series: [10768] },
  { name: "musical", words: /\bmusical(?:es)?\b/, movie: [10402], series: null },
];

export type PideWants = {
  /** The longest a movie may be, in minutes; null when they did not say. Series are Claude's call. */
  maxMinutes: number | null;
  /** The genres asked for. */
  genres: readonly string[];
  /** «Comedia o terror»: one of them is enough. */
  anyGenre: boolean;
};

export const NO_WANTS: PideWants = { maxMinutes: null, genres: [], anyGenre: false };

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Is the word at `at` inside a «no…», «sin…», «nada de…»? Only its own clause counts: «no sé qué ver quiero una comedia» asks for one. */
const negated = (text: string, at: number) => {
  const clause = text.slice(0, at).split(/[,.;:!?]|\bpero\b|\bsino\b|\bmejor\b|(?<!\bno )\bquiero\b/).at(-1) ?? "";
  return /\b(?:no(?! se\b)|sin|nada|ni|menos|excepto|tampoco|evita)\b.{0,30}$/.test(clause);
};

const HOURS: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3 };
const DURATION = String.raw`(?:(\d{2,3}) ?min\w*|(media hora)|(?:(\d|una?|dos|tres) ?)?(?:horas?|hrs?|h)\b(?: ?(?:y |con )?(media|cuarto|\d{1,2})\b)?)`;
const LIMIT = new RegExp(String.raw`\b(?:menos de|no mas de|no (?:dure|pase|duren|pasen)(?: mas)? de|maximo(?: de)?|hasta|tengo(?: solo| nomas| como)?) ${DURATION}`);

const minutesOf = (match: RegExpExecArray) => {
  if (match[1]) return Number(match[1]);
  if (match[2]) return 30;
  const hours = match[3] ? (HOURS[match[3]] ?? Number(match[3])) : 1;
  const rest = match[4] === "media" ? 30 : match[4] === "cuarto" ? 15 : Number(match[4] ?? 0);
  return hours * 60 + rest;
};

/** «Corta» said of the film. As a verb («la que corta con su novio», «se corta el pelo») it says nothing. */
const SHORT = /(?<!\b(?:que|se|le|les|lo|ella|quien) )\b(?:cortas?|cortit[ao]s?|breves?|(?<=\b(?:algo|muy|mas|bien) )corto)\b(?! (?:edad|vida|plazo|el|la|los|las|su|sus|al?|un|una)\b)/;
const LONG = /\b(?:largas?|largo|larguisim[ao]s?)\b/;

/** What one message says of length: a limit, «no limit any more», or nothing. */
const lengthOf = (text: string, refining: boolean, before: number | null): number | null | undefined => {
  // «Capítulos de menos de 30 minutos» is about a series, not about how long a movie may be.
  if (/\b(?:capitulos?|episodios?)\b/.test(text)) return undefined;
  const limit = LIMIT.exec(text);
  if (limit) return Math.min(Math.max(minutesOf(limit), 5), 300);
  const short = SHORT.exec(text);
  if (short && !negated(text, short.index)) {
    if (refining && /\bmas $/.test(text.slice(0, short.index))) return Math.min(before ?? SHORTER_MINUTES, SHORTER_MINUTES);
    return SHORT_MINUTES;
  }
  const long = LONG.exec(text);
  return long && !negated(text, long.index) ? null : undefined;
};

/** The request as it stands: what was said before, adjusted by each message after it. */
export const readWants = (text: string, history: readonly string[] = []): PideWants => {
  let maxMinutes: number | null = null;
  let genres: string[] = [];
  let anyGenre = false;
  [...history, text].forEach((raw, step) => {
    const said = plain(raw);
    if (/\botra cosa\b/.test(said)) {
      maxMinutes = null;
      genres = [];
      anyGenre = false;
    }
    const length = lengthOf(said, step > 0, maxMinutes);
    if (length !== undefined) maxMinutes = length;
    const asked: string[] = [];
    const refused = new Set<string>();
    for (const genre of GENRES) {
      const found = genre.words.exec(said);
      if (!found) continue;
      if (negated(said, found.index)) refused.add(genre.name);
      else asked.push(genre.name);
    }
    if (asked.length > 0) {
      genres = asked;
      anyGenre = asked.length > 1 && / [ou] /.test(said);
    } else genres = genres.filter((name) => !refused.has(name));
  });
  return { maxMinutes, genres, anyGenre };
};

export const wantsSomething = (wants: PideWants) => wants.maxMinutes != null || wants.genres.length > 0;

/** What Filmia knows of a title to compare with the request. */
export type PideFacts = { runtimeMinutes: number | null; genreIds: readonly number[] };

/**
 * TMDB lists the leading genre first. A comedy whose list says Drama before Comedy is a drama with
 * some humour: not what «una comedia» asks for, unless they asked for both.
 */
const isGenre = (name: string, kind: TitleKind, ids: readonly number[], asked: readonly string[]) => {
  const genre = GENRES.find((item) => item.name === name);
  const accepted = kind === "SERIES" ? genre?.series : genre?.movie;
  if (!accepted) return true;
  if (!accepted.some((id) => ids.includes(id))) return false;
  if (name !== "comedia" || asked.includes("drama")) return true;
  const drama = ids.indexOf(DRAMA);
  return drama < 0 || drama > ids.indexOf(COMEDY);
};

/** Does the title fit what they asked? What Filmia does not know about it is not held against it. */
export const fitsWants = (wants: PideWants, kind: TitleKind, facts: PideFacts) => {
  if (kind === "MOVIE" && wants.maxMinutes != null && facts.runtimeMinutes != null && facts.runtimeMinutes > wants.maxMinutes) return false;
  if (wants.genres.length === 0 || facts.genreIds.length === 0) return true;
  const is = (name: string) => isGenre(name, kind, facts.genreIds, wants.genres);
  return wants.anyGenre ? wants.genres.some(is) : wants.genres.every(is);
};
