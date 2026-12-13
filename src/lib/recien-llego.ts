import type { Platform, TitleKind } from "@/db/enums";
import { PLATFORM_VALUES, TITLE_KIND_VALUES } from "@/db/enums";
import type { ArrivalTitle } from "@/lib/service-charts";

/**
 * «Recién llegó», complete (FIL-IDEA36): everything that reached the user's platforms in the
 * last two weeks, premieres first. Pure rules, safe for the client; the read lives in
 * `recien-llego-store`. Hoy shows at most `RECIEN_LLEGO_HOY_LIMIT`; `/recien-llego` shows the
 * rest a page at a time.
 */

/** How far back «Recién llegó» looks. */
export const RECIEN_LLEGO_WINDOW_DAYS = 14;

/** «Ver 12 más» on the full page. */
export const RECIEN_LLEGO_PAGE_SIZE = 12;

/** Hoy never shows more than this; past it, «Ver las N» opens the page. */
export const RECIEN_LLEGO_HOY_LIMIT = 12;

/** Most rows one read pulls from Catalog before the per-user cut. */
export const RECIEN_LLEGO_SCAN_LIMIT = 600;

export type RecentArrival = ArrivalTitle & {
  backdropPath: string | null;
  overview: string | null;
  imdbRating: number | null;
  /** A recent release (this year or last, Mexico City): shown first and marked «Estreno». */
  premiere: boolean;
};

export type PlatformCount = { platform: Platform; count: number };

export type RecienLlegoFilters = {
  platform?: Platform;
  kind?: TitleKind;
};

const MX_YEAR = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric" });

/** A premiere is a title released this year or last year, by the Mexico City calendar. */
export const premiereSinceYear = (now: Date) => Number(MX_YEAR.format(now)) - 1;

export const isPremiere = (year: number | null, now: Date) => {
  if (year == null) return false;
  return year >= premiereSinceYear(now);
};

/** Premieres first; inside each group, the newest arrival first. */
export const orderArrivals = <T extends Pick<RecentArrival, "premiere" | "availableSince">>(rows: readonly T[]): T[] =>
  [...rows].sort((a, b) => {
    if (a.premiere !== b.premiere) return a.premiere ? -1 : 1;
    return Date.parse(b.availableSince) - Date.parse(a.availableSince);
  });

/** One chip per platform that got something, in the order the user chose their platforms. */
export const countByPlatform = (
  rows: readonly Pick<RecentArrival, "platform">[],
  userPlatforms: readonly Platform[],
): PlatformCount[] => {
  const counts = new Map<Platform, number>();
  for (const row of rows) counts.set(row.platform, (counts.get(row.platform) ?? 0) + 1);
  return userPlatforms.flatMap((platform) => {
    const count = counts.get(platform) ?? 0;
    return count > 0 ? [{ platform, count }] : [];
  });
};

export const filterArrivals = <T extends Pick<RecentArrival, "platform" | "kind">>(
  rows: readonly T[],
  filters: RecienLlegoFilters,
): T[] =>
  rows.filter(
    (row) => (!filters.platform || row.platform === filters.platform) && (!filters.kind || row.kind === filters.kind),
  );

/** The first `page` pages and how many titles are still hidden. */
export const pageOf = <T>(rows: readonly T[], page: number) => {
  const pages = Number.isInteger(page) && page > 0 ? page : 1;
  const shown = rows.slice(0, pages * RECIEN_LLEGO_PAGE_SIZE);
  return { shown, remaining: rows.length - shown.length };
};

const isPlatform = (value: string): value is Platform => (PLATFORM_VALUES as readonly string[]).includes(value);
const isKind = (value: string): value is TitleKind => (TITLE_KIND_VALUES as readonly string[]).includes(value);

/** `/recien-llego?plataforma=NETFLIX&tipo=SERIES&pagina=2`; unknown values are dropped. */
export const parseRecienLlegoFilters = (
  params: Record<string, string | string[] | undefined>,
): RecienLlegoFilters & { page: number } => {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
  const platform = first(params.plataforma);
  const kind = first(params.tipo);
  const page = Number(first(params.pagina));
  return {
    ...(isPlatform(platform) ? { platform } : {}),
    ...(isKind(kind) ? { kind } : {}),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
};

/**
 * Hoy's billboard (FIL-I75-2): the chosen platform and kind, at most `RECIEN_LLEGO_HOY_LIMIT`,
 * how many match in all (for «Ver las N»), and one chip count per platform inside the kind.
 */
export const hoyCartelera = <T extends Pick<RecentArrival, "platform" | "kind">>(
  rows: readonly T[],
  filters: RecienLlegoFilters,
  userPlatforms: readonly Platform[] = PLATFORM_VALUES,
) => {
  const matching = filterArrivals(rows, filters);
  return {
    shown: matching.slice(0, RECIEN_LLEGO_HOY_LIMIT),
    total: matching.length,
    platforms: countByPlatform(filterArrivals(rows, { kind: filters.kind }), userPlatforms),
  };
};

const MX_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Mexico_City",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const MX_WEEKDAY = new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", weekday: "short" });

/** «Hoy», «Ayer» or «Jue 3», by the Mexico City calendar. */
export const arrivalDayLabel = (availableSince: string, now: Date) => {
  const at = new Date(availableSince);
  const day = MX_DAY.format(at);
  const today = MX_DAY.format(now);
  if (day === today) return "Hoy";
  const yesterday = new Date(Date.parse(`${today}T12:00:00Z`) - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (day === yesterday) return "Ayer";
  const weekday = MX_WEEKDAY.format(at).replace(".", "");
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${Number(day.slice(8, 10))}`;
};

export type ArrivalGroup<T> = { key: string; label: string; items: T[] };

/**
 * The full page's sections (FIL-I75-3): premieres together under «Estrenos», then the rest one
 * section per arrival day (Mexico City). Rows come already ordered by `orderArrivals`.
 */
export const groupArrivals = <T extends Pick<RecentArrival, "premiere" | "availableSince">>(
  rows: readonly T[],
  now: Date,
): ArrivalGroup<T>[] => {
  const groups: ArrivalGroup<T>[] = [];
  const byKey = new Map<string, ArrivalGroup<T>>();
  for (const row of rows) {
    const key = row.premiere ? "estrenos" : `dia-${MX_DAY.format(new Date(row.availableSince))}`;
    let group = byKey.get(key);
    if (!group) {
      group = { key, label: row.premiere ? "Estrenos" : arrivalDayLabel(row.availableSince, now), items: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.items.push(row);
  }
  return groups;
};

/**
 * Which notice the full page shows instead of titles (FIL-I75-3): no platforms chosen comes
 * first, then an empty window, then a filter that leaves nothing; `null` shows the titles.
 */
export const pageNotice = <T extends Pick<RecentArrival, "platform" | "kind">>(
  userPlatforms: readonly Platform[],
  rows: readonly T[],
  filters: RecienLlegoFilters,
): "sin-plataformas" | "vacio" | "filtro-vacio" | null => {
  if (userPlatforms.length === 0) return "sin-plataformas";
  if (rows.length === 0) return "vacio";
  return filterArrivals(rows, filters).length === 0 ? "filtro-vacio" : null;
};
