/**
 * Cine (FIL-I17): the pure half — which TMDB films count as an MX theatrical release, the
 * status a release has on a given day, and the calendar helpers the pages share. No DB, no
 * fetch: the cron (`cine-store.ts`) and the pages call into this.
 */

export type CinemaReleaseStatus = "now" | "upcoming" | "gone";
export type CinemaReleaseSource = "tmdb" | "imcine";

export const CINE_TIME_ZONE = "America/Mexico_City";

/** TMDB `release_dates` types: 1 premiere (festival), 2 limited, 3 theatrical, 4 digital… */
export const RELEASE_TYPE_PREMIERE = 1;
export const RELEASE_TYPE_LIMITED = 2;
export const RELEASE_TYPE_THEATRICAL = 3;

/** Below this TMDB popularity a film is noise — unless it is Spanish-language or Mexican. */
export const MIN_POPULARITY = 5;
/** A commercial MX date this long after the original release is a re-release. */
export const RERELEASE_GAP_DAYS = 365;
/** Shorts (FICM online, Nuestro Cine MX) are not cartelera. Unknown runtime (0/null) passes. */
export const MIN_FEATURE_MINUTES = 40;
/** A row the TMDB lists stop returning for this long turns `gone`. */
export const GONE_AFTER_DAYS = 3;
/** «Estreno» tag on a poster for its first week in theaters. */
export const PREMIERE_TAG_DAYS = 7;
/** «Ya en casa»: a film counts as having left theaters this long after its MX release. */
export const HOME_AFTER_DAYS = 42;
/** «Ya en casa» looks back this far for films that were in theaters. */
export const HOME_LOOKBACK_DAYS = 183;

const DAY_MS = 24 * 60 * 60 * 1000;

export type TmdbReleaseDate = {
  type: number;
  release_date: string;
  note?: string;
  iso_639_1?: string;
  certification?: string;
};

/** What the filter reads from `/movie/{id}?append_to_response=release_dates`. */
export type CinemaCandidate = {
  tmdbId: number;
  popularity: number;
  originalLanguage: string | null;
  productionCountries: string[];
  /** Primary (worldwide) release date, `YYYY-MM-DD`. */
  releaseDate: string | null;
  runtimeMinutes?: number | null;
  /** The `MX` entry of `release_dates.results`. */
  mxReleaseDates: TmdbReleaseDate[];
};

export type CinemaVerdict =
  | { ok: true; mxReleaseDate: string }
  | { ok: false; reason: "no_theatrical" | "rerelease" | "unpopular" | "short" };

const dayOf = (value: string) => value.slice(0, 10);

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${dayOf(to)}T00:00:00Z`) - Date.parse(`${dayOf(from)}T00:00:00Z`)) / DAY_MS);

export const isMexicanOrSpanish = (candidate: Pick<CinemaCandidate, "originalLanguage" | "productionCountries">) =>
  candidate.originalLanguage === "es" || candidate.productionCountries.includes("MX");

/**
 * The commercial MX date of a film, or why it does not count. Festival dates (type 1) are
 * ignored without discarding the film (Wildwood: Morelia first, theaters a week later); a film
 * with only limited dates (type 2) is out. With several type-3 dates the latest wins, so an old
 * film's re-release is judged by its new date and then caught as a re-release.
 */
export const judgeCinemaCandidate = (candidate: CinemaCandidate): CinemaVerdict => {
  const theatrical = candidate.mxReleaseDates
    .filter((entry) => entry.type === RELEASE_TYPE_THEATRICAL && entry.release_date)
    .map((entry) => dayOf(entry.release_date))
    .sort();
  const mxReleaseDate = theatrical.at(-1);
  if (!mxReleaseDate) {
    return { ok: false, reason: "no_theatrical" };
  }

  if (candidate.releaseDate && daysBetween(candidate.releaseDate, mxReleaseDate) > RERELEASE_GAP_DAYS) {
    return { ok: false, reason: "rerelease" };
  }

  if (candidate.runtimeMinutes && candidate.runtimeMinutes < MIN_FEATURE_MINUTES) {
    return { ok: false, reason: "short" };
  }

  if (candidate.popularity < MIN_POPULARITY && !isMexicanOrSpanish(candidate)) {
    return { ok: false, reason: "unpopular" };
  }

  return { ok: true, mxReleaseDate };
};

/** Today's calendar day in Mexico City, `YYYY-MM-DD`. */
export const mxToday = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: CINE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

export const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${dayOf(day)}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

export const releaseStatusOn = (mxReleaseDate: string, today: string): "now" | "upcoming" =>
  dayOf(mxReleaseDate) <= today ? "now" : "upcoming";

export type StoredRelease = { mxReleaseDate: string; source: CinemaReleaseSource; popularity: number };

/**
 * What a release row becomes when a source reports it: an IMCINE date always wins and TMDB never
 * replaces it (TMDB still refreshes the popularity); the status follows the resulting date.
 */
export const mergeRelease = (
  existing: StoredRelease | null,
  incoming: StoredRelease,
  today: string,
): StoredRelease & { status: "now" | "upcoming" } => {
  const keepImcine = existing?.source === "imcine" && incoming.source === "tmdb";
  const merged: StoredRelease = keepImcine
    ? { mxReleaseDate: existing.mxReleaseDate, source: "imcine", popularity: incoming.popularity }
    : {
        mxReleaseDate: incoming.mxReleaseDate,
        source: incoming.source,
        popularity: incoming.source === "imcine" ? Math.max(existing?.popularity ?? 0, incoming.popularity) : incoming.popularity,
      };
  return { ...merged, status: releaseStatusOn(merged.mxReleaseDate, today) };
};

export const isGone = (lastSeenAt: Date, now = new Date()) =>
  now.getTime() - lastSeenAt.getTime() >= GONE_AFTER_DAYS * DAY_MS;

export const isPremiereWeek = (mxReleaseDate: string, today: string) => {
  const age = daysBetween(mxReleaseDate, today);
  return age >= 0 && age < PREMIERE_TAG_DAYS;
};

/** «Estreno» stays on a poster this many days after its premiere day («Hoy»). */
export const PREMIERE_RECENT_DAYS = 3;

/** Poster tag (FIL-I23-4, P3): «Hoy» on the premiere day, «Estreno» up to three days after, else none. */
export const premiereTag = (mxReleaseDate: string, today: string): "Hoy" | "Estreno" | null => {
  const age = daysBetween(mxReleaseDate, today);
  if (age === 0) {
    return "Hoy";
  }
  return age > 0 && age <= PREMIERE_RECENT_DAYS ? "Estreno" : null;
};

/** Which edges of a horizontal rail hide more content: "", "left", "right" or "left right". */
export const railFade = (scrollLeft: number, clientWidth: number, scrollWidth: number) =>
  [scrollLeft > 1 ? "left" : null, scrollLeft + clientWidth < scrollWidth - 1 ? "right" : null].filter(Boolean).join(" ");

const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MONTHS_LONG = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const WEEKDAYS_SHORT = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];

const parts = (day: string) => {
  const date = new Date(`${dayOf(day)}T12:00:00Z`);
  return { date, month: date.getUTCMonth(), dayOfMonth: date.getUTCDate(), weekday: date.getUTCDay() };
};

/** «6 nov» */
export const formatShortDay = (day: string) => {
  const { dayOfMonth, month } = parts(day);
  return `${dayOfMonth} ${MONTHS_SHORT[month]}`;
};

/** Ticket stub: `{ weekday: "JUE", day: 22 }`. */
export const ticketStub = (day: string) => {
  const { weekday, dayOfMonth } = parts(day);
  return { weekday: WEEKDAYS_SHORT[weekday] ?? "", day: dayOfMonth };
};

export const monthName = (day: string) => MONTHS_LONG[parts(day).month] ?? "";

/** Monday of the week a day falls in (MX weeks start on Monday; premieres land on Thursday). */
export const weekStart = (day: string) => {
  const { weekday } = parts(day);
  return addDays(day, -((weekday + 6) % 7));
};

export type WeekGroup<T> = { week: string; month: string; items: T[] };

/** Releases grouped by week (ascending), each week carrying the month of its first release. */
export const groupByWeek = <T extends { mxReleaseDate: string }>(items: readonly T[]): WeekGroup<T>[] => {
  const groups = new Map<string, T[]>();
  for (const item of [...items].sort((a, b) => a.mxReleaseDate.localeCompare(b.mxReleaseDate))) {
    const week = weekStart(item.mxReleaseDate);
    const bucket = groups.get(week) ?? [];
    bucket.push(item);
    groups.set(week, bucket);
  }
  return [...groups.entries()].map(([week, bucket]) => ({
    week,
    month: monthName(bucket[0]?.mxReleaseDate ?? week),
    items: bucket,
  }));
};

/**
 * End of the Próximamente timeline: December 31 of the year after the current MX one (FIL-94), so
 * December still shows a whole year ahead. The cron fetches up to the same day.
 */
export const upcomingHorizon = (today: string) => `${Number(today.slice(0, 4)) + 1}-12-31`;

/** «enero», or «enero 2027» when the day is not in `today`'s year. */
export const monthHeading = (day: string, today?: string) =>
  today && day.slice(0, 4) !== today.slice(0, 4) ? `${monthName(day)} ${day.slice(0, 4)}` : monthName(day);

/** «Actualizado hace 3 h» from the newest lastSeenAt; null when it is fresh (under 26 h). */
export const staleLabel = (lastRunAt: Date | null, now = new Date()) => {
  if (!lastRunAt) {
    return null;
  }
  const hours = Math.floor((now.getTime() - lastRunAt.getTime()) / (60 * 60 * 1000));
  if (hours < 26) {
    return null;
  }
  return hours < 48 ? `Actualizado hace ${hours} h` : `Actualizado hace ${Math.floor(hours / 24)} días`;
};

/**
 * The ficha's theater chip (FIL-I23-3) and badge share one rule: shown while Cine knows the film
 * is in theaters or coming, hidden once it streams flatrate in MX (the theaters are old news).
 */
export const cinemaChipFor = <T extends { status: "now" | "upcoming"; mxReleaseDate: string }>(
  cinema: T | null,
  flatrateCount: number,
): T | null => (cinema && flatrateCount === 0 ? cinema : null);

/** Thursday that opened the premiere week `today` falls in (MX premieres land on Thursday). */
export const premiereWeekStart = (today: string) => {
  const { weekday } = parts(today);
  return addDays(today, -((weekday + 3) % 7));
};

export type CarteleraOrder = "recientes" | "populares";

export const parseCarteleraOrder = (value: unknown): CarteleraOrder => {
  const raw = Array.isArray(value) ? value.at(-1) : value;
  return raw === "populares" ? "populares" : "recientes";
};

/**
 * Cartelera B (FIL-I23-5): «Esta semana» holds the films that opened in the premiere week in
 * progress (Thursday to Wednesday); «Siguen en cartelera» the rest, by date or by popularity.
 */
export const splitCartelera = <T extends { mxReleaseDate: string; popularity: number }>(
  films: readonly T[],
  today: string,
  order: CarteleraOrder = "recientes",
) => {
  const weekStart = premiereWeekStart(today);
  const weekEnd = addDays(weekStart, 6);
  const thisWeek = films.filter((film) => film.mxReleaseDate >= weekStart && film.mxReleaseDate <= weekEnd);
  const rest = films.filter((film) => film.mxReleaseDate < weekStart || film.mxReleaseDate > weekEnd);
  const sorted =
    order === "populares"
      ? [...rest].sort((a, b) => b.popularity - a.popularity || b.mxReleaseDate.localeCompare(a.mxReleaseDate))
      : [...rest].sort((a, b) => b.mxReleaseDate.localeCompare(a.mxReleaseDate) || b.popularity - a.popularity);
  return { weekStart, thisWeek, rest: sorted };
};

/** A title people here can read: at least one Latin letter (TMDB's es-MX falls back to the original script). */
export const hasLatinLetters = (name: string | null | undefined) => /\p{Script=Latin}/u.test(name ?? "");

/**
 * P4 (FIL-I23-6): the name Cine stores for a film whose es-MX title has no Latin letters: the
 * en-US title when it has them, else the original. A readable stored name is never replaced.
 */
export const readableTitle = (stored: string, enName: string | null | undefined) =>
  hasLatinLetters(stored) ? stored : hasLatinLetters(enName) ? (enName as string).trim() : stored;

/**
 * FIL-30: films on your Quiero ver (and not already seen: the badge says «Quiero ver» only then)
 * go first, each group in its incoming order. Read once on the server, so the list does not jump
 * while you add or remove a film; the new order shows on the next visit.
 */
/**
 * Quiero ver on Cine: films already in theaters first (newest premiere), then the ones
 * that are not yet (soonest date). Anything else stays at the end.
 */
export const orderWatchlistCinema = <T extends { status: string; mxReleaseDate: string }>(films: readonly T[]): T[] => {
  const rank = (status: string) => (status === "now" ? 0 : status === "upcoming" ? 1 : 2);
  return [...films].sort((a, b) => {
    const byStatus = rank(a.status) - rank(b.status);
    if (byStatus !== 0) {
      return byStatus;
    }
    return a.status === "now"
      ? b.mxReleaseDate.localeCompare(a.mxReleaseDate)
      : a.mxReleaseDate.localeCompare(b.mxReleaseDate);
  });
};

export const watchlistFirst = <T extends { tmdbId: number }>(
  films: readonly T[],
  entries: readonly { tmdbId: number; kind: string; inWatchlist: boolean; watched: boolean }[],
): T[] => {
  const wanted = new Set(entries.filter((entry) => entry.kind === "MOVIE" && entry.inWatchlist && !entry.watched).map((entry) => entry.tmdbId));
  if (wanted.size === 0) {
    return [...films];
  }
  return [...films.filter((film) => wanted.has(film.tmdbId)), ...films.filter((film) => !wanted.has(film.tmdbId))];
};

/**
 * A premiere not yet in MX cinemas (UX-03): its ficha offers only what can be done before it
 * opens (Quiero ver, Lista). `today` is the MX calendar day (`mxToday()`).
 */
export const isPrerelease = (
  cinema: { status: "now" | "upcoming"; mxReleaseDate: string } | null,
  today: string,
) => cinema?.status === "upcoming" && cinema.mxReleaseDate > today;

/**
 * Days to a premiere for the countdown on Próximamente (FIL-I46-4): 0 on the day, negative once
 * it opened. Calendar days in Mexico City (both sides are `YYYY-MM-DD`).
 */
export const daysUntilPremiere = (mxReleaseDate: string, today: string) =>
  Math.round(
    (Date.parse(`${mxReleaseDate.slice(0, 10)}T12:00:00Z`) - Date.parse(`${today.slice(0, 10)}T12:00:00Z`)) / 86_400_000,
  );

/** «Hoy», «Mañana», «En 12 días»; nothing once it opened. */
export const countdownLabel = (mxReleaseDate: string, today: string) => {
  const days = daysUntilPremiere(mxReleaseDate, today);
  if (!Number.isFinite(days) || days < 0) return null;
  if (days === 0) return "Hoy";
  if (days === 1) return "Mañana";
  return `En ${days} días`;
};

/** Cine's big ticket (FIL-100) goes through this many films. */
export const CARTELERA_PICKS = 5;

/**
 * Which films get the big ticket: not the ones you saw, first the ones in Quiero ver, then the
 * ones with someone you follow, then by popularity. If you saw them all, the popular ones stay.
 */
export const pickCartelera = <T extends { tmdbId: number; popularity: number; known: unknown }>(
  films: readonly T[],
  entries: Parameters<typeof watchlistFirst>[1],
  limit = CARTELERA_PICKS,
): T[] => {
  const seen = new Set(entries.filter((entry) => entry.kind === "MOVIE" && entry.watched).map((entry) => entry.tmdbId));
  const unseen = films.filter((film) => !seen.has(film.tmdbId));
  const ranked = [...(unseen.length > 0 ? unseen : films)].sort(
    (a, b) => Number(b.known != null) - Number(a.known != null) || b.popularity - a.popularity,
  );
  return watchlistFirst(ranked, entries).slice(0, limit);
};

/** The day most of a week's films open on (Thursday, usually). */
export const leadDay = (films: readonly { mxReleaseDate: string }[]) => {
  const counts = new Map<string, number>();
  for (const film of films) {
    counts.set(film.mxReleaseDate, (counts.get(film.mxReleaseDate) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "";
};

/** «7.ª semana en cines», from the premiere day; its first week reads «Recién estrenada». */
export const weeksInTheaters = (mxReleaseDate: string, today: string) => {
  const week = Math.floor(Math.max(0, -daysUntilPremiere(mxReleaseDate, today)) / 7) + 1;
  return week === 1 ? "Recién estrenada" : `${week}.ª semana en cines`;
};

const WEEKDAYS_LONG = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** «jueves» */
export const weekdayName = (day: string) => WEEKDAYS_LONG[parts(day).weekday] ?? "";

/** «Jueves 28 de enero» */
export const formatLongDay = (day: string) => {
  const name = weekdayName(day);
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${parts(day).dayOfMonth} de ${monthName(day)}`;
};

/** The two lines of a date block: `{ day: 28, month: "ene" }`. */
export const dateBlock = (day: string) => {
  const { dayOfMonth, month } = parts(day);
  return { day: dayOfMonth, month: MONTHS_SHORT[month] ?? "" };
};

export type PremiereWeek<T> = { week: string; lead: string; items: T[]; more: number };

/**
 * Próximos jueves (FIL-100): the next `maxWeeks` weeks with premieres, each with the day most of
 * them open and its first `perWeek` films: Quiero ver, then someone you follow, then popularity.
 */
export const premiereWeeks = <T extends { tmdbId: number; mxReleaseDate: string; popularity: number; known: unknown }>(
  films: readonly T[],
  today: string,
  entries: Parameters<typeof watchlistFirst>[1],
  { maxWeeks = 6, perWeek = 4 }: { maxWeeks?: number; perWeek?: number } = {},
): PremiereWeek<T>[] =>
  groupByWeek(films.filter((film) => film.mxReleaseDate > today))
    .slice(0, maxWeeks)
    .map(({ week, items }) => {
      const ranked = [...items].sort((a, b) => Number(b.known != null) - Number(a.known != null) || b.popularity - a.popularity);
      return {
        week,
        lead: leadDay(items),
        items: watchlistFirst(ranked, entries).slice(0, perWeek),
        more: Math.max(0, items.length - perWeek),
      };
    });

/** The order things had when the page opened; what arrived later goes at the end (FIL-151). */
export const keepOrder = <T extends { id: string }>(arrived: readonly string[], items: readonly T[]): T[] => {
  const place = new Map(arrived.map((id, index) => [id, index]));
  return items
    .map((item, index) => ({ item, at: place.get(item.id) ?? arrived.length + index }))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);
};
