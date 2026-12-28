import type { FilmographyEntry, PersonFilmography, PersonSummary } from "@/lib/person-filmography";
import { oscarTickets, type PersonOscars } from "@/lib/person-oscars";
import type { SearchResultFacts } from "@/lib/search-result-facts";

/**
 * The person view «su carrera es la página» (FIL-99): the order of the carousel, where it opens,
 * what it says about each film and the «Ver las N» wall, as pure functions tested without the page.
 */

type FactsOf = (entry: FilmographyEntry) => SearchResultFacts | null;
type LibraryStatus = "watched" | "watchlist" | null;
type StatusOf = (entry: FilmographyEntry) => LibraryStatus;

export type CareerFilm = { entry: FilmographyEntry; upcoming: boolean };

export const careerKey = ({ kind, tmdbId }: Pick<FilmographyEntry, "kind" | "tmdbId">) => `${kind}:${tmdbId}`;

/** Oldest to newest, then what is coming (the next release first, undated last). */
export const careerFilms = (data: Pick<PersonFilmography, "entries" | "upcoming">): CareerFilm[] => [
  ...[...data.entries].reverse().map((entry) => ({ entry, upcoming: false })),
  ...data.upcoming.map((entry) => ({ entry, upcoming: true })),
];

/**
 * Where the carousel opens: the best known you saved in Quiero ver, else the best known you have not
 * seen, else the next release, else the latest. It only reads what the page already has, so the
 * carousel never jumps when ratings or platforms land later.
 */
export const careerStart = (films: readonly CareerFilm[], statusOf: StatusOf) => {
  const best = (wanted: LibraryStatus) =>
    films.reduce(
      (found, film, index) =>
        !film.upcoming &&
        statusOf(film.entry) === wanted &&
        (found < 0 || film.entry.votes > films[found]!.entry.votes)
          ? index
          : found,
      -1,
    );
  const saved = best("watchlist");
  if (saved >= 0) return saved;
  const unseen = best(null);
  if (unseen >= 0) return unseen;
  const next = films.findIndex((film) => film.upcoming);
  return next >= 0 ? next : Math.max(0, films.length - 1);
};

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «18 de octubre», with the year when it is not this one. */
export const longDate = (date: string, today: string) => {
  const [year, month, day] = date.split("-").map(Number);
  const label = `${day} de ${MONTHS[(month ?? 1) - 1]}`;
  return String(year) === today.slice(0, 4) ? label : `${label} de ${year}`;
};

/** The line over the title in the middle of the carousel. */
export const careerLabel = (
  film: CareerFilm,
  {
    status,
    watchedOn,
    isStart,
    seen,
    today,
  }: { status: LibraryStatus; watchedOn: string | null; isStart: boolean; seen: number; today: string },
) => {
  if (film.upcoming) {
    if (isStart) return "Lo próximo";
    return film.entry.date ? `Se estrena el ${longDate(film.entry.date, today)}` : "En camino";
  }
  if (status === "watched") return watchedOn ? `La viste el ${longDate(watchedOn, today)}` : "Ya la viste";
  if (isStart) return seen > 0 ? "Sigue con" : "Empieza por";
  return status === "watchlist" ? "En tu Quiero ver" : "Te falta verla";
};

type Kinds = { movies: number; series: number };

const workNoun = ({ movies, series }: Kinds) => (series === 0 ? "película" : movies === 0 ? "serie" : null);

/** «2 de 7 vistas», or the two ends of the road. */
export const seenLine = (seen: number, total: number, kinds: Kinds) => {
  if (total <= 0) return null;
  const noun = workNoun(kinds);
  if (seen <= 0) return noun ? "Aún no has visto ninguna" : "Aún no has visto nada";
  if (seen < total) return `${seen} de ${total} ${noun ? "vistas" : "vistos"}`;
  if (total === 1) return "Ya la viste";
  return noun ? `Viste sus ${total} ${noun}s` : `Viste sus ${total} títulos`;
};

/** The seen line plus what is still to come, so it adds up to the number of «Ver las N» (FIL-149). */
export const careerCountLine = (seen: number, data: Pick<PersonFilmography, "entries" | "upcoming"> & Kinds) => {
  const line = seenLine(seen, data.entries.length, data);
  const coming = data.upcoming.length > 0 ? `${data.upcoming.length} por estrenarse` : null;
  return [line, coming].filter(Boolean).join(" · ") || null;
};

/** «Ver las 10», «Ver los 88» when films and series mix. */
export const seeAllLabel = (films: readonly CareerFilm[]) => {
  if (films.length <= 1) return "Ver todo";
  const mixed = new Set(films.map((film) => film.entry.kind)).size > 1;
  return `Ver ${mixed ? "los" : "las"} ${films.length}`;
};

/* ── The name ───────────────────────────────────────────────────────────────────────────────── */

const PARTICLES = new Set(["de", "del", "della", "di", "da", "dos", "du", "la", "le", "van", "von", "der", "den", "ten", "el", "al", "bin", "san", "st."]);
const SUFFIX = /^(jr|sr)\.?$|^(ii|iii|iv)$/i;
/** Where the family name goes first: these names are never cut. */
const FAMILY_FIRST = /\b(korea|china|hong kong|taiwan|vietnam|viet nam|singapore|macau|macao|hungary)\b/i;

/** «Guillermo» + «del Toro», «Robert» + «Downey Jr.»; one line when there is a single word. */
export const splitName = (name: string): [string, string] | [string] => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return [words[0] ?? ""];
  let at = words.length - 1;
  if (SUFFIX.test(words[at]!) && at > 1) at -= 1;
  while (at > 1 && PARTICLES.has(words[at - 1]!.toLowerCase())) at -= 1;
  return [words.slice(0, at).join(" "), words.slice(at).join(" ")];
};

/** Below this the photo's background is a black studio one and disappears into the page. */
const DARK_EDGE = 0.2;

/** How the portrait melts into the page (FIL-99): the lighter its background, the more it is dimmed. */
export const portraitTone = (edge: number | null | undefined): { tone: "dark" | "light"; brightness: number } => {
  const light = edge ?? 1;
  return light < DARK_EDGE
    ? { tone: "dark", brightness: 1.04 }
    : { tone: "light", brightness: Math.round(Math.min(0.88, Math.max(0.66, 0.66 + (0.9 - light) * 0.4)) * 100) / 100 };
};

/** «Todo Eggers»; the full name when we cannot tell which part is the family name. */
export const wallTitle = (person: Pick<PersonSummary, "name" | "placeOfBirth">) => {
  const [first, last] = splitName(person.name);
  const sure = Boolean(last && person.placeOfBirth && !FAMILY_FIRST.test(person.placeOfBirth));
  return sure ? `Todo ${last}` : `Todo ${last ? person.name.trim() : first}`;
};

/** «New York City, 1983», «South Shields, 1937 – 2025»: only what TMDB has. */
export const originLine = (person: Pick<PersonSummary, "birthday" | "deathday" | "placeOfBirth">) => {
  const place = person.placeOfBirth?.split(",")[0]?.trim();
  const born = person.birthday?.slice(0, 4);
  const died = person.deathday?.slice(0, 4);
  const life = born && died ? `${born} – ${died}` : born ? born : died ? `† ${died}` : null;
  return [place || null, life].filter(Boolean).join(", ") || null;
};

/* ── Óscar ──────────────────────────────────────────────────────────────────────────────────── */

export type OscarFilm = {
  key: string;
  year: number;
  title: string | null;
  tmdbId: number | null;
  posterPath: string | null;
  awards: { key: string; categoryEs: string; won: boolean }[];
};

/** One block per film and ceremony, newest first, what they won on top. */
export const oscarFilms = (oscars: PersonOscars): OscarFilm[] => {
  const films = new Map<string, OscarFilm>();
  for (const { row, won } of oscarTickets(oscars)) {
    const key = `${row.year}:${row.title ?? row.key}`;
    const film = films.get(key) ?? { key, year: row.year, title: row.title, tmdbId: row.tmdbId, posterPath: row.posterPath, awards: [] };
    film.tmdbId ??= row.tmdbId;
    film.posterPath ??= row.posterPath;
    film.awards.push({ key: row.key, categoryEs: row.categoryEs, won });
    films.set(key, film);
  }
  return [...films.values()];
};

/* ── «Ver las N» ────────────────────────────────────────────────────────────────────────────── */

export const WALL_FILTERS = ["all", "mine", "seen", "unseen", "upcoming"] as const;
export type WallFilter = (typeof WALL_FILTERS)[number];
export type WallSort = "mine" | "recent" | "oldest" | "imdb" | "taste";

export const WALL_FILTER_LABEL: Record<WallFilter, string> = {
  all: "Todas",
  mine: "En mis plataformas",
  seen: "Vistas",
  unseen: "Sin ver",
  upcoming: "Próximas",
};

export const WALL_SORT_LABEL: Record<WallSort, string> = {
  mine: "Mis plataformas primero",
  recent: "Más recientes",
  oldest: "Más antiguas",
  imdb: "Mejor en IMDb",
  taste: "Más cerca de tu gusto",
};

/** The Academy's line: a film of 40 minutes or less is a short. */
export const SHORT_MAX_MINUTES = 40;

export const isShort = (entry: FilmographyEntry, factsOf: FactsOf) => {
  const minutes = entry.kind === "MOVIE" ? factsOf(entry)?.runtimeMinutes : null;
  return minutes != null && minutes > 0 && minutes <= SHORT_MAX_MINUTES;
};

const matches = (film: CareerFilm, filter: WallFilter, statusOf: StatusOf, factsOf: FactsOf) => {
  switch (filter) {
    case "all":
      return true;
    case "mine":
      return factsOf(film.entry)?.onMine === true;
    case "seen":
      return statusOf(film.entry) === "watched";
    case "unseen":
      return !film.upcoming && statusOf(film.entry) !== "watched";
    case "upcoming":
      return film.upcoming;
  }
};

const TASTE_RANK = { alta: 3, media: 2, baja: 1 } as const;

export type WallSection = { title: string | null; films: CareerFilm[] };

/** The wall: how many each chip holds and the posters to draw, your platforms on top by default. */
export const careerWall = (
  films: readonly CareerFilm[],
  { filter, sort, shorts, statusOf, factsOf }: { filter: WallFilter; sort: WallSort; shorts: boolean; statusOf: StatusOf; factsOf: FactsOf },
) => {
  const pool = shorts ? [...films] : films.filter((film) => !isShort(film.entry, factsOf));
  const counts = Object.fromEntries(
    WALL_FILTERS.map((value) => [value, pool.filter((film) => matches(film, value, statusOf, factsOf)).length]),
  ) as Record<WallFilter, number>;
  const shown = pool.filter((film) => matches(film, filter, statusOf, factsOf));
  if (sort !== "oldest") shown.reverse();
  const imdb = (film: CareerFilm) => factsOf(film.entry)?.imdbRating ?? -1;
  const taste = (film: CareerFilm) => {
    const level = factsOf(film.entry)?.affinity?.level;
    return level ? TASTE_RANK[level] : 0;
  };
  // Array sort is stable: ties stay newest first.
  if (sort === "imdb") shown.sort((a, b) => imdb(b) - imdb(a));
  if (sort === "taste") shown.sort((a, b) => taste(b) - taste(a) || imdb(b) - imdb(a));

  let sections: WallSection[] = [{ title: null, films: shown }];
  if (sort === "mine") {
    const mine = shown.filter((film) => matches(film, "mine", statusOf, factsOf));
    const rest = shown.filter((film) => !mine.includes(film));
    sections =
      mine.length > 0 && rest.length > 0
        ? [
            { title: "En mis plataformas", films: mine },
            { title: "Las demás", films: rest },
          ]
        : sections;
  }
  const checking = pool.filter((film) => {
    const facts = factsOf(film.entry);
    return !film.upcoming && (!facts || facts.pending || facts.providersPending);
  }).length;
  return { counts, total: shown.length, sections: sections.filter((section) => section.films.length > 0), checking };
};
