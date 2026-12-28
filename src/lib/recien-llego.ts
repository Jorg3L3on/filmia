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

/** Hoy never shows more than this; past it, «Ver los N» opens the page. */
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

/**
 * One chip per platform that got something, in the order the user chose their platforms. `keep` is
 * the chosen one: it stays with 0, so there is always a chip to tap to take the filter off.
 */
export const countByPlatform = (
  rows: readonly Pick<RecentArrival, "platform">[],
  userPlatforms: readonly Platform[],
  keep?: Platform,
): PlatformCount[] => {
  const counts = new Map<Platform, number>();
  for (const row of rows) counts.set(row.platform, (counts.get(row.platform) ?? 0) + 1);
  return userPlatforms.flatMap((platform) => {
    const count = counts.get(platform) ?? 0;
    return count > 0 || platform === keep ? [{ platform, count }] : [];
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

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** What the full page keeps in its address: the filters, how far it goes and which days are open. */
export type RecienLlegoView = RecienLlegoFilters & { page: number; days: string[] };

/** The address of the full page for a view; what is at its default is left out. */
export const recienLlegoHref = ({ platform, kind, page = 1, days = [] }: Partial<RecienLlegoView>) => {
  const params = new URLSearchParams();
  if (platform) params.set("plataforma", platform);
  if (kind) params.set("tipo", kind);
  if (page > 1) params.set("pagina", String(page));
  const open = days.map((key) => key.replace(/^dia-/, "")).filter((day) => DAY_KEY.test(day));
  if (open.length > 0) params.set("dias", open.join("_"));
  const query = params.toString();
  return query ? `/recien-llego?${query}` : "/recien-llego";
};

/** `/recien-llego?plataforma=NETFLIX&tipo=SERIES&pagina=2&dias=2026-12-09`; unknown values are dropped. */
export const parseRecienLlegoFilters = (params: Record<string, string | string[] | undefined>): RecienLlegoView => {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
  const platform = first(params.plataforma);
  const kind = first(params.tipo);
  const page = Number(first(params.pagina));
  return {
    ...(isPlatform(platform) ? { platform } : {}),
    ...(isKind(kind) ? { kind } : {}),
    page: Number.isInteger(page) && page > 0 ? page : 1,
    days: first(params.dias)
      .split("_")
      .filter((day) => DAY_KEY.test(day))
      .slice(0, RECIEN_LLEGO_WINDOW_DAYS + 1)
      .map((day) => `dia-${day}`),
  };
};

/**
 * Hoy's billboard (FIL-I75-2): the chosen platform and kind, at most `RECIEN_LLEGO_HOY_LIMIT`,
 * how many match in all (for «Ver los N»), and one chip count per platform inside the kind.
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
    platforms: countByPlatform(filterArrivals(rows, { kind: filters.kind }), userPlatforms, filters.platform),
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

/** Columns of the day grid on the phone, from 640 px and from 1024 px (see `.rlp-days`). */
export const RECIEN_LLEGO_DAY_COLUMNS = [3, 4, 6] as const;

export type DayColumns = (typeof RECIEN_LLEGO_DAY_COLUMNS)[number];

/** The grid widths at which a day of `total` titles takes more than two rows (FIL-I84-4). */
export const dayOverflows = (total: number): DayColumns[] =>
  RECIEN_LLEGO_DAY_COLUMNS.filter((columns) => total > columns * 2);

export type PageDay<T> = ArrivalGroup<T> & {
  /** Every title of that day under the current filters, not only the ones on this page. */
  total: number;
  /** Opened with «Ver los N de este día»: all of its titles are shown. */
  open: boolean;
  /** Grid widths where the closed day hides titles past its second row and shows the button. */
  overflows: DayColumns[];
};

/** A closed day shows at most this many titles: two rows of the widest grid. */
export const RECIEN_LLEGO_DAY_PREVIEW = RECIEN_LLEGO_DAY_COLUMNS[RECIEN_LLEGO_DAY_COLUMNS.length - 1] * 2;

/**
 * The full page's sections (FIL-I84-4). Titles are taken in order, 12 per page as before, but a
 * day is taken as a whole: an opened day with every title, a closed one with its first
 * `RECIEN_LLEGO_DAY_PREVIEW` (CSS trims them to two rows and shows «Ver los N de este día").
 * What a closed day hides is not paged: only its button opens it. Premieres page one by one.
 */
export const pageDays = <T extends Pick<RecentArrival, "premiere" | "availableSince">>(
  rows: readonly T[],
  page: number,
  now: Date,
  openDays: ReadonlySet<string>,
) => {
  const pages = Number.isInteger(page) && page > 0 ? page : 1;
  const full = groupArrivals(rows, now);
  const keyOf = new Map<T, string>();
  for (const group of full) for (const row of group.items) keyOf.set(row, group.key);
  const fullByKey = new Map(full.map((group) => [group.key, group]));
  const take = (group: ArrivalGroup<T>) =>
    group.key === "estrenos" || openDays.has(group.key) ? group.items : group.items.slice(0, RECIEN_LLEGO_DAY_PREVIEW);

  const visibleSet = new Set<T>();
  let budget = pages * RECIEN_LLEGO_PAGE_SIZE;
  for (const row of rows) {
    if (budget <= 0) break;
    if (visibleSet.has(row)) continue;
    const key = keyOf.get(row) ?? "";
    if (key === "estrenos") {
      visibleSet.add(row);
      budget -= 1;
      continue;
    }
    const group = fullByKey.get(key);
    if (!group) continue;
    const taken = take(group);
    if (!taken.includes(row)) continue;
    for (const item of taken) visibleSet.add(item);
    // An opened day costs the page what it cost closed: opening one never leaves «Ver más» without days to add.
    budget -= Math.min(taken.length, RECIEN_LLEGO_DAY_PREVIEW);
  }
  const reachable = full.flatMap(take);
  const visibleRows = rows.filter((row) => visibleSet.has(row));
  const groups = groupArrivals(visibleRows, now);
  const estrenos = groups.find((group) => group.key === "estrenos");
  const days: PageDay<T>[] = groups
    .filter((group) => group.key !== "estrenos")
    .map((group) => {
      const total = fullByKey.get(group.key)?.items.length ?? group.items.length;
      return { ...group, total, open: openDays.has(group.key), overflows: dayOverflows(total) };
    });
  return { estrenos, days, visible: visibleRows.length, remaining: reachable.length - visibleRows.length };
};
