import { and, desc, eq, gte, inArray, isNull, lt, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { catalog, db, platformCatalogDays, platformCrawlRuns, type Platform, type TitleKind } from "@/db";
import { catalogIdFor } from "@/lib/catalog-core";
import { PLATFORMS } from "@/lib/labels";
import type { CrawlStatus } from "@/lib/recien-llego/origins";
import { matchWatchProviderPlatform, STREAMING_PLATFORM_TMDB } from "@/lib/streaming-platforms";
import type { TmdbDetails } from "@/lib/tmdb-details";
import type { WatchProvidersMxData } from "@/lib/watch-providers";
import { TMDB_DISCOVER_MAX_PAGE, type CrawlPage, type CrawlPageQuery } from "./crawl-tmdb";

/**
 * FIL-IDEA42 · the daily crawl of each supported platform's catalog in Mexico (TMDB discover,
 * included in the subscription). Each call walks pages under `budgetMs` and saves a cursor, so a
 * later call the same day goes on where it stopped. Once every platform is walked to its last page:
 * - the first complete day (none in the last `LOOKBACK_DAYS`) is only a baseline: nothing stamped;
 * - otherwise what a platform carries today and did not carry on the last complete day is a
 *   candidate. Each candidate is confirmed on the title (TMDB watch/providers: the platform includes
 *   it in the subscription in Mexico today) and then stamped: `Catalog.availableSince` = now with
 *   origin `recorrido`, unless the title already has a stamp (never overwritten). Titles not in
 *   Catalog are added from TMDB details (no OMDb).
 * A day that could not be walked whole (page cap, or the day ended first) is `partial` and stamps
 * nothing; an error leaves it `failed`, and a later call the same day retries from the cursor.
 */

export type PlatformCrawlResult = {
  /** Crawl day, `YYYY-MM-DD` in Mexico City time. */
  day: string;
  /** True when this call fetched or stamped something; false when the day was already settled. */
  ran: boolean;
  status: CrawlStatus;
  pagesFetched: number;
  arrivals: number;
  catalogAdded: number;
};

/** One walk of the crawl: one platform, one kind. */
export type CrawlTarget = { platform: Platform; kind: TitleKind };

type CrawlCursor = {
  /** Index in the targets list; `targets.length` once every platform is walked. */
  target: number;
  /** Next page to fetch of that target. */
  page: number;
  /** TMDB's page count for that target, once its first page is in. */
  totalPages: number | null;
  /** Some target had more pages than TMDB serves: the day can only be partial. */
  truncated: boolean;
};

export type CrawlDeps = {
  fetchPage: (query: CrawlPageQuery) => Promise<CrawlPage>;
  /** Where a candidate arrival streams in Mexico today (confirms the subscription offer). */
  fetchProviders: (tmdbId: number, kind: TitleKind) => Promise<WatchProvidersMxData>;
  /** Details of a title the crawl must add to Catalog; null when TMDB has none. */
  fetchTitle: (tmdbId: number, kind: TitleKind) => Promise<TmdbDetails | null>;
};

/** Every supported platform, movies then series. */
export const CRAWL_TARGETS: readonly CrawlTarget[] = PLATFORMS.flatMap((platform) => [
  { platform, kind: "MOVIE" as const },
  { platform, kind: "SERIES" as const },
]);

/** Pages fetched at once inside one target. */
const CONCURRENCY = 4;
/** A last complete day older than this is no yardstick: today becomes a new baseline. */
export const LOOKBACK_DAYS = 3;
/** Candidate arrivals confirmed at once on TMDB. */
const DETAILS_CONCURRENCY = 5;

/** The crawl day for an instant: the calendar date in Mexico City (no DST since 2022). */
export const crawlDay = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

const shiftDay = (day: string, days: number) => {
  const at = new Date(`${day}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
};

/** The provider id a platform's rows are stored under (its first TMDB id). */
export const crawlProviderId = (platform: Platform) => STREAMING_PLATFORM_TMDB[platform].providerIds[0]!;

const START: CrawlCursor = { target: 0, page: 1, totalPages: null, truncated: false };

const parseCursor = (value: unknown): CrawlCursor => {
  const raw = (value ?? {}) as Partial<CrawlCursor>;
  return {
    target: Number.isInteger(raw.target) && raw.target! >= 0 ? raw.target! : 0,
    page: Number.isInteger(raw.page) && raw.page! >= 1 ? raw.page! : 1,
    totalPages: Number.isInteger(raw.totalPages) ? raw.totalPages! : null,
    truncated: raw.truncated === true,
  };
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 500);

const defaultDeps = async (): Promise<CrawlDeps> => {
  const [{ fetchCrawlPage, fetchCrawlProviders }, { getTmdbDetails }] = await Promise.all([import("./crawl-tmdb"), import("@/lib/tmdb")]);
  return { fetchPage: fetchCrawlPage, fetchProviders: fetchCrawlProviders, fetchTitle: (tmdbId, kind) => getTmdbDetails(tmdbId, kind) };
};

const runIn = async <T, R>(items: readonly T[], size: number, work: (item: T) => Promise<R>) => {
  const out: R[] = [];
  for (let index = 0; index < items.length; index += size) {
    out.push(...(await Promise.all(items.slice(index, index + size).map(work))));
  }
  return out;
};

/**
 * Stamp today's arrivals against `previousDay` and add what Catalog lacks. Safe to run twice: a
 * stamped title keeps its stamp and an added one is not added again.
 */
const stampArrivals = async (day: string, previousDay: string, now: Date, deps: CrawlDeps) => {
  const prevProviders = (
    await db.selectDistinct({ providerId: platformCatalogDays.providerId }).from(platformCatalogDays).where(eq(platformCatalogDays.day, previousDay))
  ).map((row) => row.providerId);
  // A platform the last complete day did not walk has no yardstick: none of its titles is «new».
  if (prevProviders.length === 0) {
    return { arrivals: 0, catalogAdded: 0 };
  }
  const prev = alias(platformCatalogDays, "prev");
  const fresh = await db
    .select({ providerId: platformCatalogDays.providerId, kind: platformCatalogDays.kind, tmdbId: platformCatalogDays.tmdbId })
    .from(platformCatalogDays)
    .leftJoin(
      prev,
      and(
        eq(prev.day, previousDay),
        eq(prev.providerId, platformCatalogDays.providerId),
        eq(prev.kind, platformCatalogDays.kind),
        eq(prev.tmdbId, platformCatalogDays.tmdbId),
      ),
    )
    .where(and(eq(platformCatalogDays.day, day), inArray(platformCatalogDays.providerId, prevProviders), isNull(prev.tmdbId)));
  if (fresh.length === 0) {
    return { arrivals: 0, catalogAdded: 0 };
  }

  const providerPlatform = new Map(PLATFORMS.map((platform) => [crawlProviderId(platform), platform]));
  const titles = new Map<string, { kind: TitleKind; tmdbId: number; platforms: Set<Platform> }>();
  for (const row of fresh) {
    const platform = providerPlatform.get(row.providerId);
    if (!platform) continue;
    const id = catalogIdFor(row.kind, row.tmdbId);
    const entry = titles.get(id) ?? { kind: row.kind, tmdbId: row.tmdbId, platforms: new Set<Platform>() };
    entry.platforms.add(platform);
    titles.set(id, entry);
  }

  const ids = [...titles.keys()];
  const existing = new Map(
    (await db.select({ id: catalog.id, availableSince: catalog.availableSince }).from(catalog).where(inArray(catalog.id, ids))).map(
      (row) => [row.id, row],
    ),
  );

  let arrivals = 0;
  let catalogAdded = 0;
  const linked = new Set(existing.keys());
  // A title stamped before keeps its date and origin: nothing to ask TMDB about it.
  const candidates = [...titles].filter(([id]) => !existing.get(id)?.availableSince);

  await runIn(candidates, DETAILS_CONCURRENCY, async ([id, title]) => {
    let providers: WatchProvidersMxData;
    let details: TmdbDetails | null = null;
    try {
      // Confirm on the title itself that the platform includes it in the subscription in Mexico:
      // discover's filters are not trusted alone (TMDB forum, 2024).
      providers = await deps.fetchProviders(title.tmdbId, title.kind);
      if (!providers.flatrate.some((offer) => title.platforms.has(matchWatchProviderPlatform(offer)!))) return;
      if (!existing.has(id)) details = await deps.fetchTitle(title.tmdbId, title.kind);
    } catch {
      // One title TMDB cannot answer for today is skipped, not the whole day.
      return;
    }

    if (existing.has(id)) {
      const stamped = await db
        .update(catalog)
        .set({ availableSince: now, arrivalOrigin: "recorrido", watchProvidersMx: providers, watchProvidersFetchedAt: now })
        .where(and(eq(catalog.id, id), isNull(catalog.availableSince)))
        .returning({ id: catalog.id });
      arrivals += stamped.length;
      return;
    }

    const name = details?.name?.trim();
    if (!details || !name) return;
    const inserted = await db
      .insert(catalog)
      .values({
        id,
        tmdbId: title.tmdbId,
        kind: title.kind,
        name,
        originalName: details.originalName,
        alternateNames: details.alternateNames,
        year: details.year,
        posterPath: details.posterPath,
        backdropPath: details.backdropPath,
        runtimeMinutes: details.runtimeMinutes,
        overview: details.overview,
        tmdbGenres: details.genres,
        tmdbKeywords: details.keywords,
        tmdbPeople: details.people,
        originalLanguage: details.originalLanguage,
        watchProvidersMx: providers,
        watchProvidersFetchedAt: now,
        availableSince: now,
        arrivalOrigin: "recorrido",
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .returning({ id: catalog.id });
    linked.add(id);
    if (inserted.length > 0) {
      catalogAdded += 1;
      arrivals += 1;
    }
  });

  // Today's rows point at the Catalog row once the title is in Filmia.
  await runIn([...linked], 20, (id) => {
    const title = titles.get(id)!;
    return db
      .update(platformCatalogDays)
      .set({ catalogId: id })
      .where(
        and(
          eq(platformCatalogDays.day, day),
          eq(platformCatalogDays.kind, title.kind),
          eq(platformCatalogDays.tmdbId, title.tmdbId),
          isNull(platformCatalogDays.catalogId),
        ),
      );
  });

  return { arrivals, catalogAdded };
};

export const runPlatformCrawl = async (options: {
  now?: Date;
  budgetMs: number;
  deps?: CrawlDeps;
  targets?: readonly CrawlTarget[];
  /** Pages walked per target at most (TMDB serves 500). */
  maxPages?: number;
  /** Milliseconds clock for the budget; tests pass their own. */
  clock?: () => number;
}): Promise<PlatformCrawlResult> => {
  const now = options.now ?? new Date();
  const clock = options.clock ?? Date.now;
  const startedAt = clock();
  const targets = options.targets ?? CRAWL_TARGETS;
  const maxPages = Math.min(options.maxPages ?? TMDB_DISCOVER_MAX_PAGE, TMDB_DISCOVER_MAX_PAGE);
  const day = crawlDay(now);

  // An earlier day still walking never finished: it can only be partial.
  await db
    .update(platformCrawlRuns)
    .set({ status: "partial", finishedAt: now })
    .where(and(lt(platformCrawlRuns.day, day), eq(platformCrawlRuns.status, "running")));

  await db.insert(platformCrawlRuns).values({ day, status: "running", cursor: START, startedAt: now }).onConflictDoNothing();
  const [run] = await db.select().from(platformCrawlRuns).where(eq(platformCrawlRuns.day, day));
  const settled = (status: CrawlStatus, ran: boolean): PlatformCrawlResult => ({
    day,
    ran,
    status,
    pagesFetched: run!.pagesFetched,
    arrivals: run!.arrivals,
    catalogAdded: run!.catalogAdded,
  });
  if (!run) throw new Error(`PlatformCrawlRun ${day} could not be read.`);
  if (run.status !== "running" && run.status !== "failed") {
    return settled(run.status, false);
  }

  const deps = options.deps ?? (await defaultDeps());
  let cursor = parseCursor(run.cursor);
  let { pagesFetched, titlesSeen } = run;
  const save = (patch: Partial<typeof platformCrawlRuns.$inferInsert>) =>
    db.update(platformCrawlRuns).set({ cursor, pagesFetched, titlesSeen, ...patch }).where(eq(platformCrawlRuns.day, day));
  const result = (status: CrawlStatus, arrivals = run.arrivals, catalogAdded = run.catalogAdded): PlatformCrawlResult => ({
    day,
    ran: true,
    status,
    pagesFetched,
    arrivals,
    catalogAdded,
  });

  try {
    if (run.status === "failed") {
      await save({ status: "running", error: null });
    }
    while (cursor.target < targets.length) {
      if (clock() - startedAt >= options.budgetMs) {
        await save({});
        return result("running");
      }
      const target = targets[cursor.target]!;
      const last = cursor.totalPages == null ? cursor.page : Math.min(cursor.totalPages, maxPages);
      const pages: number[] = [];
      for (let page = cursor.page; page <= last && pages.length < CONCURRENCY; page += 1) pages.push(page);
      const fetched = await Promise.all(
        pages.map((page) => deps.fetchPage({ providerIds: STREAMING_PLATFORM_TMDB[target.platform].providerIds, kind: target.kind, page })),
      );
      const providerId = crawlProviderId(target.platform);
      const rows = [...new Set(fetched.flatMap((page) => page.tmdbIds))].map((tmdbId) => ({ day, providerId, kind: target.kind, tmdbId }));
      if (rows.length > 0) {
        await db.insert(platformCatalogDays).values(rows).onConflictDoNothing();
      }
      pagesFetched += pages.length;
      titlesSeen += rows.length;

      const totalPages = cursor.totalPages ?? fetched[0]!.totalPages;
      const next = pages[pages.length - 1]! + 1;
      if (next > Math.min(totalPages, maxPages)) {
        cursor = { target: cursor.target + 1, page: 1, totalPages: null, truncated: cursor.truncated || totalPages > maxPages };
      } else {
        cursor = { ...cursor, page: next, totalPages };
      }
      await save({});
    }

    if (cursor.truncated) {
      await save({ status: "partial", finishedAt: now });
      return result("partial");
    }

    const [previous] = await db
      .select({ day: platformCrawlRuns.day })
      .from(platformCrawlRuns)
      .where(
        and(
          lt(platformCrawlRuns.day, day),
          gte(platformCrawlRuns.day, shiftDay(day, -LOOKBACK_DAYS)),
          or(eq(platformCrawlRuns.status, "complete"), eq(platformCrawlRuns.status, "baseline")),
        ),
      )
      .orderBy(desc(platformCrawlRuns.day))
      .limit(1);

    let status: CrawlStatus = "baseline";
    let arrivals = 0;
    let catalogAdded = 0;
    if (previous) {
      ({ arrivals, catalogAdded } = await stampArrivals(day, previous.day, now, deps));
      status = "complete";
    }
    arrivals += run.arrivals;
    catalogAdded += run.catalogAdded;
    await save({ status, arrivals, catalogAdded, finishedAt: now, cursor: null });
    // Only today is the yardstick from now on.
    await db.delete(platformCatalogDays).where(lt(platformCatalogDays.day, day));
    return result(status, arrivals, catalogAdded);
  } catch (error) {
    await save({ status: "failed", error: errorText(error) });
    return result("failed");
  }
};
