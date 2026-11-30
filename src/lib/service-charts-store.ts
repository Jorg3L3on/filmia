import { and, asc, desc, eq, gte, inArray, isNotNull, or, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { appSetting, catalog, db, serviceCharts, titles, tonightRecos, type Platform, type TitleKind } from "@/db";
import { findOrCreateCatalog } from "@/lib/catalog";
import { enrichCatalog } from "@/lib/catalog-enrich";
import { addDays, mxToday } from "@/lib/cine-core";
import { ensureReadableTitle, needsEnrichment } from "@/lib/cine-store";
import { PLATFORMS } from "@/lib/labels";
import {
  collectLatestWeek,
  dedupeShows,
  expectedLatestWeekEnd,
  isOfficialListUsable,
  matchCandidates,
  NETFLIX_TOP10_URL,
  netflixMxTitleUrl,
  netflixTop10PageUrl,
  parseNetflixTitleName,
  parseTop10ImportRecord,
  parseTop10VideoIds,
  previousRanksFor,
  streamLines,
  top10ImportIsCurrent,
  videoIdFor,
  weekStartOf,
  type Top10ImportRecord,
  type Top10Row,
} from "@/lib/netflix-top10";
import { arrivalPlatform } from "@/lib/platform-arrivals";
import { runPool } from "@/lib/run-pool";
import {
  ARRIVALS_LIMIT,
  ARRIVALS_WINDOW_DAYS,
  CHART_KINDS,
  CHART_SIZE,
  GEMS_LIMIT,
  parseChartSource,
  pickGems,
  pickSeedRail,
  snapshotRows,
  type ArrivalTitle,
  type ChartEntry,
  type ServiceChart,
} from "@/lib/service-charts";
import { matchWatchProviderPlatform, STREAMING_PLATFORM_TMDB } from "@/lib/streaming-platforms";
import { parseStoredWatchProviders } from "@/lib/watch-providers";
import { discoverTmdb, searchTmdbTitles, tmdbBackdropUrl, type TmdbDiscoverResult, type TmdbEnglishHit } from "@/lib/tmdb";
import { fetchMxWatchProviders } from "@/lib/watch-providers-fetch";

/** AppSetting key: how the last Netflix import went (Top10ImportRecord, FIL-63). */
const NETFLIX_IMPORT_SETTING = "netflix-top10-import";

/** New Catalog rows enriched per run: enrichment spends the shared OMDb budget. */
const MAX_ENRICH_PER_RUN = 30;

const DISCOVER_CONCURRENCY = 3;

/** An official list older than this (days from its week start) gives way to popularity again. */
const OFFICIAL_FRESH_DAYS = 16;

type Budget = { left: number; enriched: number };

export type ServiceChartsRunSummary = {
  lists: number;
  rows: number;
  /** Catalog rows this run created. */
  created: number;
  /** Lists left as they were because a fresh official list holds them. */
  kept: string[];
  enriched: number;
  /** `PLATFORM/KIND` lists that came back short (fewer than 10) or failed. */
  short: string[];
  failed: string[];
};

/** One discover result → its shared Catalog row (never overwritten), enriched within the budget. */
const materialize = async (
  result: Pick<TmdbDiscoverResult, "tmdbId" | "name" | "originalName" | "year" | "posterPath">,
  kind: TitleKind,
  budget: Budget,
) => {
  const { row, created } = await findOrCreateCatalog({
    tmdbId: result.tmdbId,
    kind,
    name: result.name,
    originalName: result.originalName,
    year: result.year,
    posterPath: result.posterPath,
  });
  if (kind === "MOVIE") {
    await ensureReadableTitle(row).catch(() => null);
  }
  if ((created || needsEnrichment(row)) && budget.left > 0) {
    budget.left -= 1;
    try {
      if (await enrichCatalog(row)) {
        budget.enriched += 1;
      }
    } catch {
      // The row stands with the discover snapshot; a later run enriches it.
    }
  }
  return { catalogId: row.id, created };
};

/** One platform and kind: discover → Catalog rows → replace the stored snapshot. */
const refreshOne = async (platform: Platform, kind: TitleKind, period: string, budget: Budget, now: Date) => {
  const previousRows = await db
    .select({ catalogId: serviceCharts.catalogId, rank: serviceCharts.rank, source: serviceCharts.source, period: serviceCharts.period })
    .from(serviceCharts)
    .where(and(eq(serviceCharts.platform, platform), eq(serviceCharts.kind, kind)));
  // A fresh official list (Netflix, FIL-I47-2) wins over popularity until it is two weeks stale.
  if (previousRows.length > 0 && previousRows.every((row) => row.source === "official" && row.period >= addDays(period, -OFFICIAL_FRESH_DAYS))) {
    return { rows: previousRows.length, created: 0, kept: true };
  }
  const comparable = previousRows.filter((row) => row.source === "popularity");

  const results = await discoverTmdb({
    kind,
    sortBy: "popularity.desc",
    withWatchProviders: STREAMING_PLATFORM_TMDB[platform].providerIds,
    watchRegion: "MX",
    watchMonetizationTypes: "flatrate",
  });

  const entries: ChartEntry[] = [];
  let created = 0;
  // In order, one at a time: the rank is the discover position.
  for (const result of results) {
    if (entries.length >= CHART_SIZE) break;
    if (!result.posterPath) continue;
    const materialized = await materialize(result, kind, budget);
    if (materialized.created) created += 1;
    entries.push({ catalogId: materialized.catalogId });
  }

  const rows = snapshotRows(entries, new Map(comparable.map((row) => [row.catalogId, row.rank])));
  if (rows.length === 0) {
    // An empty answer never wipes the list people saw yesterday.
    return { rows: 0, created, kept: false };
  }

  await db.batch([
    db.delete(serviceCharts).where(and(eq(serviceCharts.platform, platform), eq(serviceCharts.kind, kind))),
    db.insert(serviceCharts).values(
      rows.map((row) => ({
        platform,
        kind,
        rank: row.rank,
        catalogId: row.catalogId,
        source: "popularity",
        period,
        previousRank: row.previousRank,
        weeksOnList: null,
        computedAt: now,
      })),
    ),
  ]);
  return { rows: rows.length, created, kept: false };
};

/**
 * Nightly step (FIL-I47-1): for every supported platform, TMDB discover MX flatrate by popularity,
 * films and series apart; keeps the first ten with a poster. TMDB is called here only — Hoy reads
 * the table.
 */
export const refreshServiceCharts = async (
  options: { platforms?: readonly Platform[]; now?: Date } = {},
): Promise<ServiceChartsRunSummary> => {
  const now = options.now ?? new Date();
  const period = mxToday(now);
  const budget: Budget = { left: MAX_ENRICH_PER_RUN, enriched: 0 };
  const jobs = (options.platforms ?? PLATFORMS).flatMap((platform) => CHART_KINDS.map((kind) => ({ platform, kind })));
  const summary: ServiceChartsRunSummary = { lists: 0, rows: 0, created: 0, kept: [], enriched: 0, short: [], failed: [] };

  await runPool(jobs, DISCOVER_CONCURRENCY, async ({ platform, kind }) => {
    const label = `${platform}/${kind}`;
    try {
      const result = await refreshOne(platform, kind, period, budget, now);
      if (result.kept) {
        summary.kept.push(label);
        return;
      }
      summary.rows += result.rows;
      summary.created += result.created;
      if (result.rows > 0) summary.lists += 1;
      if (result.rows < CHART_SIZE) summary.short.push(`${label}:${result.rows}`);
    } catch {
      summary.failed.push(label);
    }
  });

  summary.enriched = budget.enriched;
  summary.short.sort();
  summary.failed.sort();
  return summary;
};

export type NetflixImportKindSummary = { rows: number; matched: number; written: boolean; unmatched: string[] };

export type NetflixImportSummary =
  | { ok: true; skipped: "up_to_date"; week: string }
  | { ok: false; error: "fetch_failed" | "file_empty" }
  | { ok: true; week: string; films: NetflixImportKindSummary; series: NetflixImportKindSummary };

const streamsOnNetflix = async (tmdbId: number, kind: TitleKind) => {
  const providers = await fetchMxWatchProviders(tmdbId, kind).catch(() => null);
  return Boolean(providers?.flatrate.some((offer) => matchWatchProviderPlatform(offer) === "NETFLIX"));
};

/**
 * The first of up to three exact-name candidates that streams on Netflix MX (flatrate), skipping
 * titles another row of the list already took.
 */
const firstOnNetflix = async (
  name: string,
  hits: readonly TmdbEnglishHit[],
  kind: TitleKind,
  taken: ReadonlySet<number> = new Set(),
) => {
  for (const candidate of matchCandidates(name, hits).filter((hit) => !taken.has(hit.tmdbId)).slice(0, 3)) {
    if (await streamsOnNetflix(candidate.tmdbId, kind)) return candidate;
  }
  return null;
};

const fetchNetflixPage = async (url: string, fetchImpl: typeof fetch) => {
  const response = await fetchImpl(url, { cache: "no-store", headers: { "accept-language": "es-MX,es;q=0.9" } });
  return response.ok ? response.text() : null;
};

/**
 * The Spanish name Netflix Mexico gives a row (FIL-63): its video id from the week's Top 10 page
 * (read once per kind), then the heading of its title page. Null when either page fails.
 */
const spanishNames = (kind: TitleKind, weekEnd: string, fetchImpl: typeof fetch) => {
  let ids: Promise<Map<string, number>> | null = null;
  return async (row: Top10Row) => {
    ids ??= fetchNetflixPage(netflixTop10PageUrl(kind, weekEnd), fetchImpl)
      .then((html) => (html ? parseTop10VideoIds(html) : new Map<string, number>()))
      .catch(() => new Map<string, number>());
    const videoId = videoIdFor(row, await ids);
    if (videoId == null) return null;
    const html = await fetchNetflixPage(netflixMxTitleUrl(videoId), fetchImpl).catch(() => null);
    return html ? parseNetflixTitleName(html) : null;
  };
};

/**
 * The TMDB title for each Netflix row, in two passes: every row by its English name first; then
 * the rows left by the Spanish name Netflix MX shows, searched in es-MX (TMDB has «The Grinch»
 * where Netflix says «Dr. Seuss' The Grinch», and only «El Club del Pie Izquierdo» for «The Left
 * Foot Club»). A Spanish name can be shared («El Grinch» is also the 2000 film, its own row), so
 * the second pass skips titles the first one took. Always on Netflix MX, never fuzzy (FIL-63).
 */
const matchRows = async (rows: readonly Top10Row[], spanishName: (row: Top10Row) => Promise<string | null>) => {
  const hits = new Map<Top10Row, TmdbEnglishHit>();
  const failed = new Set<Top10Row>();
  for (const row of rows) {
    try {
      const hit = await firstOnNetflix(row.showTitle, await searchTmdbTitles(row.showTitle, row.kind, "en-US"), row.kind);
      if (hit) hits.set(row, hit);
    } catch {
      failed.add(row);
    }
  }
  const taken = new Set([...hits.values()].map((hit) => hit.tmdbId));
  for (const row of rows) {
    if (hits.has(row) || failed.has(row)) continue;
    try {
      const name = await spanishName(row);
      if (!name) continue;
      const hit = await firstOnNetflix(name, await searchTmdbTitles(name, row.kind, "es-MX"), row.kind, taken);
      if (hit) {
        hits.set(row, hit);
        taken.add(hit.tmdbId);
      }
    } catch {
      // Reported below as unmatched.
    }
  }
  return hits;
};

const importKind = async (
  rows: readonly Top10Row[],
  kind: TitleKind,
  week: { start: string; end: string },
  record: Top10ImportRecord | null,
  budget: Budget,
  now: Date,
  fetchImpl: typeof fetch,
): Promise<NetflixImportKindSummary & { previousRanks: Record<string, number> }> => {
  const ofKind = dedupeShows(rows.filter((row) => row.kind === kind));
  const hits = await matchRows(ofKind, spanishNames(kind, week.end, fetchImpl));
  const matched: { catalogId: string; weeks: number }[] = [];
  const unmatched: string[] = [];
  for (const row of ofKind) {
    const hit = hits.get(row);
    if (!hit) {
      unmatched.push(`${row.rank}. ${row.showTitle}`);
      continue;
    }
    try {
      const { catalogId } = await materialize(
        { tmdbId: hit.tmdbId, name: hit.enName, originalName: hit.originalName, year: hit.year, posterPath: hit.posterPath },
        kind,
        budget,
      );
      if (matched.some((entry) => entry.catalogId === catalogId)) {
        // Two rows on one title is a wrong match: say so, and the week is tried again.
        unmatched.push(`${row.rank}. ${row.showTitle} (repetida)`);
        continue;
      }
      matched.push({ catalogId, weeks: row.weeks });
    } catch {
      unmatched.push(`${row.rank}. ${row.showTitle}`);
    }
  }

  const previous = await db
    .select({
      catalogId: serviceCharts.catalogId,
      rank: serviceCharts.rank,
      source: serviceCharts.source,
      period: serviceCharts.period,
      previousRank: serviceCharts.previousRank,
    })
    .from(serviceCharts)
    .where(and(eq(serviceCharts.platform, "NETFLIX"), eq(serviceCharts.kind, kind)));
  const previousRanks = previousRanksFor(previous, week.start, record?.week === week.start ? record.previousRanks[kind] : undefined);

  if (!isOfficialListUsable(matched.length)) {
    // Too few to call it the official list: Netflix keeps «Lo más popular».
    return { rows: ofKind.length, matched: matched.length, written: false, unmatched, previousRanks };
  }

  await db.batch([
    db.delete(serviceCharts).where(and(eq(serviceCharts.platform, "NETFLIX"), eq(serviceCharts.kind, kind))),
    db.insert(serviceCharts).values(
      // Numbered as shown: a row that still did not match (or a show's second season) leaves no gap.
      matched.map((entry, index) => ({
        platform: "NETFLIX" as const,
        kind,
        rank: index + 1,
        catalogId: entry.catalogId,
        source: "official",
        period: week.start,
        previousRank: previousRanks[entry.catalogId] ?? null,
        weeksOnList: entry.weeks,
        computedAt: now,
      })),
    ),
  ]);
  return { rows: ofKind.length, matched: matched.length, written: true, unmatched, previousRanks };
};

/**
 * Weekly step (FIL-I47-2): Netflix's own Top 10 for Mexico, films and series. Downloads the file
 * (streamed, MX rows of the latest week only) once a newer week should be out; titles are matched
 * to TMDB by English name, then by the Spanish name Netflix MX shows, among those streaming on
 * Netflix MX (FIL-63). Ranks are numbered as shown; rows still unmatched are reported and the week
 * is tried again on the next run until it is whole. Under six matches a kind keeps popularity.
 */
export const importNetflixTop10 = async (
  options: { now?: Date; force?: boolean; fetchImpl?: typeof fetch } = {},
): Promise<NetflixImportSummary> => {
  const now = options.now ?? new Date();
  const today = mxToday(now);
  const expectedStart = weekStartOf(expectedLatestWeekEnd(today));
  const records = await db
    .select({ value: appSetting.value })
    .from(appSetting)
    .where(eq(appSetting.key, NETFLIX_IMPORT_SETTING))
    .catch(() => []);
  const record = parseTop10ImportRecord(records[0]?.value);
  if (!options.force) {
    const [stored] = await db
      .select({ period: serviceCharts.period })
      .from(serviceCharts)
      .where(and(eq(serviceCharts.platform, "NETFLIX"), eq(serviceCharts.source, "official")))
      .orderBy(desc(serviceCharts.period))
      .limit(1);
    // A week with rows that did not match is tried again on each run until it is whole (FIL-63).
    if (stored && top10ImportIsCurrent(stored.period, expectedStart, record)) {
      return { ok: true, skipped: "up_to_date", week: stored.period };
    }
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  let rows: Top10Row[];
  try {
    const response = await fetchImpl(NETFLIX_TOP10_URL, { cache: "no-store" });
    if (!response.ok || !response.body) {
      return { ok: false, error: "fetch_failed" };
    }
    rows = await collectLatestWeek(streamLines(response.body as unknown as AsyncIterable<Uint8Array>), "MX");
  } catch {
    return { ok: false, error: "fetch_failed" };
  }
  if (rows.length === 0) {
    return { ok: false, error: "file_empty" };
  }

  const week = { start: weekStartOf(rows[0]!.week), end: rows[0]!.week };
  const budget: Budget = { left: MAX_ENRICH_PER_RUN, enriched: 0 };
  const { previousRanks: filmRanks, ...films } = await importKind(rows, "MOVIE", week, record, budget, now, fetchImpl);
  const { previousRanks: seriesRanks, ...series } = await importKind(rows, "SERIES", week, record, budget, now, fetchImpl);
  const next: Top10ImportRecord = {
    week: week.start,
    complete: films.written && series.written && films.unmatched.length === 0 && series.unmatched.length === 0,
    previousRanks: { MOVIE: filmRanks, SERIES: seriesRanks },
  };
  await db
    .insert(appSetting)
    .values({ key: NETFLIX_IMPORT_SETTING, value: next, updatedAt: now })
    .onConflictDoUpdate({ target: appSetting.key, set: { value: next, updatedAt: now } });
  return { ok: true, week: week.start, films, series };
};

/** The stored lists for these platforms, ranks in order. Empty before 0028 is applied. */
export const getServiceCharts = async (platforms: readonly Platform[]): Promise<ServiceChart[]> => {
  if (platforms.length === 0) {
    return [];
  }
  let rows;
  try {
    rows = await db
      .select({
        platform: serviceCharts.platform,
        kind: serviceCharts.kind,
        rank: serviceCharts.rank,
        source: serviceCharts.source,
        period: serviceCharts.period,
        previousRank: serviceCharts.previousRank,
        weeksOnList: serviceCharts.weeksOnList,
        catalogId: catalog.id,
        tmdbId: catalog.tmdbId,
        name: catalog.name,
        originalName: catalog.originalName,
        year: catalog.year,
        posterPath: catalog.posterPath,
      })
      .from(serviceCharts)
      .innerJoin(catalog, eq(catalog.id, serviceCharts.catalogId))
      .where(inArray(serviceCharts.platform, [...platforms]))
      .orderBy(asc(serviceCharts.platform), asc(serviceCharts.kind), asc(serviceCharts.rank));
  } catch {
    return [];
  }

  const charts = new Map<string, ServiceChart>();
  for (const row of rows) {
    const key = `${row.platform}:${row.kind}`;
    let chart = charts.get(key);
    if (!chart) {
      chart = { platform: row.platform, kind: row.kind, source: parseChartSource(row.source), period: row.period, titles: [] };
      charts.set(key, chart);
    }
    chart.titles.push({
      catalogId: row.catalogId,
      tmdbId: row.tmdbId,
      kind: row.kind,
      name: row.name,
      originalName: row.originalName,
      year: row.year,
      posterPath: row.posterPath,
      rank: row.rank,
      previousRank: row.previousRank,
      weeksOnList: row.weeksOnList,
    });
  }
  return [...charts.values()];
};

/**
 * «Recién llegó»: catalogued titles whose flatrate MX offer appeared in the last week on one of
 * the user's platforms, minus what the user already watched. Newest first.
 */
export const getRecentArrivals = async (
  userId: string,
  platforms: readonly Platform[],
  now = new Date(),
): Promise<ArrivalTitle[]> => {
  if (platforms.length === 0) {
    return [];
  }
  const since = new Date(now.getTime() - ARRIVALS_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const [rows, watched] = await Promise.all([
    db
      .select({
        catalogId: catalog.id,
        tmdbId: catalog.tmdbId,
        kind: catalog.kind,
        name: catalog.name,
        originalName: catalog.originalName,
        year: catalog.year,
        posterPath: catalog.posterPath,
        availableSince: catalog.availableSince,
        watchProvidersMx: catalog.watchProvidersMx,
      })
      .from(catalog)
      .where(and(isNotNull(catalog.availableSince), gte(catalog.availableSince, since)))
      .orderBy(desc(catalog.availableSince))
      .limit(200),
    db
      .select({ catalogId: titles.catalogId })
      .from(titles)
      .where(and(eq(titles.userId, userId), isNotNull(titles.watchedAt))),
  ]);
  const seen = new Set(watched.map((row) => row.catalogId));

  const arrivals: ArrivalTitle[] = [];
  for (const row of rows) {
    if (arrivals.length >= ARRIVALS_LIMIT) break;
    if (!row.availableSince || row.availableSince > now || seen.has(row.catalogId)) continue;
    const platform = arrivalPlatform(row.watchProvidersMx, platforms);
    if (!platform) continue;
    arrivals.push({
      catalogId: row.catalogId,
      tmdbId: row.tmdbId,
      kind: row.kind,
      name: row.name,
      originalName: row.originalName,
      year: row.year,
      posterPath: row.posterPath,
      platform,
      availableSince: row.availableSince.toISOString(),
    });
  }
  return arrivals;
};

/* ---------------------------------------------------------------------------------------------
 * FIL-I47-4: «Joyas que ya pagas» and «Porque te gustó».
 * ------------------------------------------------------------------------------------------- */

export type GemTitle = {
  catalogId: string;
  tmdbId: number;
  kind: TitleKind;
  name: string;
  originalName: string | null;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  imdbRating: number | null;
  imdbVotes: number | null;
  rtScore: number | null;
  metascore: number | null;
  /** Platforms that include it (flatrate MX), as stored. */
  platforms: Platform[];
};

/** How many critic-proven candidates the shared list keeps (most-voted first). */
const GEM_CANDIDATES = 400;

/**
 * The critic-proven titles that stream flatrate in MX, shared by every user and cached for an
 * hour: one scan of Catalog per hour, not per Hoy visit. The per-user cut happens in memory.
 */
const loadGemCandidates = unstable_cache(
  async (): Promise<GemTitle[]> => {
    const rows = await db
      .select({
        catalogId: catalog.id,
        tmdbId: catalog.tmdbId,
        kind: catalog.kind,
        name: catalog.name,
        originalName: catalog.originalName,
        year: catalog.year,
        posterPath: catalog.posterPath,
        backdropPath: catalog.backdropPath,
        imdbRating: catalog.imdbRating,
        imdbVotes: catalog.imdbVotes,
        rtScore: catalog.rtScore,
        metascore: catalog.metascore,
        watchProvidersMx: catalog.watchProvidersMx,
      })
      .from(catalog)
      .where(
        and(
          isNotNull(catalog.watchProvidersMx),
          isNotNull(catalog.backdropPath),
          or(gte(catalog.imdbRating, 7.8), gte(catalog.rtScore, 90), gte(catalog.metascore, 80)),
        ),
      )
      .orderBy(sql`${catalog.imdbVotes} DESC NULLS LAST`)
      .limit(GEM_CANDIDATES);
    return rows.flatMap(({ watchProvidersMx, ...row }) => {
      const flatrate = parseStoredWatchProviders(watchProvidersMx)?.flatrate ?? [];
      const platforms = [...new Set(flatrate.flatMap((offer) => matchWatchProviderPlatform(offer) ?? []))];
      return platforms.length > 0 ? [{ ...row, platforms }] : [];
    });
  },
  ["hoy-gem-candidates", "v1"],
  { revalidate: 3600 },
);

/**
 * «Joyas que ya pagas»: critic gems on the user's platforms, outside today's charts, not watched.
 * Database only (cached); empty on any failure.
 */
export const getGems = async (
  userId: string,
  platforms: readonly Platform[],
  charts: readonly ServiceChart[],
): Promise<(GemTitle & { platform: Platform; backdropUrl: string })[]> => {
  if (platforms.length === 0) return [];
  try {
    const [candidates, watched] = await Promise.all([
      loadGemCandidates().catch(() => []),
      db
        .select({ catalogId: titles.catalogId })
        .from(titles)
        .where(and(eq(titles.userId, userId), isNotNull(titles.watchedAt))),
    ]);
    const exclude = new Set([
      ...charts.flatMap((chart) => chart.titles.map((title) => title.catalogId)),
      ...watched.map((row) => row.catalogId),
    ]);
    const mine = candidates.flatMap((candidate) => {
      const platform = platforms.find((value) => candidate.platforms.includes(value));
      return platform ? [{ ...candidate, platform }] : [];
    });
    return pickGems(mine, exclude, GEMS_LIMIT).flatMap((gem) => {
      const backdropUrl = tmdbBackdropUrl(gem.backdropPath, "w780");
      return backdropUrl ? [{ ...gem, backdropUrl }] : [];
    });
  } catch {
    return [];
  }
};

export type SeedRail = {
  seedCatalogId: string;
  seedName: string;
  seedPosterPath: string | null;
  /** True when the seed is in Quiero ver (not watched): «Porque elegiste X». */
  chosen: boolean;
  titles: {
    catalogId: string;
    tmdbId: number;
    kind: TitleKind;
    name: string;
    originalName: string | null;
    year: number | null;
    posterPath: string | null;
  }[];
};

/**
 * «Porque te gustó X» / «Porque elegiste X»: the nightly recommendations grouped by the library
 * title that seeded them; the seed with most rows wins. Not-yet-owned titles only.
 */
export const getSeedRail = async (userId: string): Promise<SeedRail | null> => {
  try {
    const rows = await db
      .select({
        catalogId: catalog.id,
        tmdbId: catalog.tmdbId,
        kind: catalog.kind,
        name: catalog.name,
        originalName: catalog.originalName,
        year: catalog.year,
        posterPath: catalog.posterPath,
        seedCatalogId: tonightRecos.seedCatalogId,
        seedName: tonightRecos.seedName,
        rank: tonightRecos.rank,
      })
      .from(tonightRecos)
      .innerJoin(catalog, eq(catalog.id, tonightRecos.catalogId))
      .where(and(eq(tonightRecos.userId, userId), isNotNull(tonightRecos.seedCatalogId)));
    if (rows.length === 0) return null;
    const owned = new Set(
      (
        await db
          .select({ catalogId: titles.catalogId })
          .from(titles)
          .where(and(eq(titles.userId, userId), inArray(titles.catalogId, rows.map((row) => row.catalogId))))
      ).map((row) => row.catalogId),
    );
    const rail = pickSeedRail(rows.filter((row) => !owned.has(row.catalogId) && Boolean(row.posterPath)));
    if (!rail) return null;
    const [seed] = await db
      .select({ posterPath: catalog.posterPath, watchedAt: titles.watchedAt })
      .from(catalog)
      .leftJoin(titles, and(eq(titles.catalogId, catalog.id), eq(titles.userId, userId)))
      .where(eq(catalog.id, rail.seedCatalogId))
      .limit(1);
    return {
      seedCatalogId: rail.seedCatalogId,
      seedName: rail.seedName,
      seedPosterPath: seed?.posterPath ?? null,
      chosen: seed ? seed.watchedAt == null : false,
      titles: rail.titles.map((title) => ({
        catalogId: title.catalogId,
        tmdbId: title.tmdbId,
        kind: title.kind,
        name: title.name,
        originalName: title.originalName,
        year: title.year,
        posterPath: title.posterPath,
      })),
    };
  } catch {
    return null;
  }
};
