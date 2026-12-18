import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { catalog, db, platformCatalogDays, platformCrawlRuns, type TitleKind } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { catalogIdFor } from "@/lib/catalog-core";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";
import type { TmdbDetails } from "@/lib/tmdb-details";
import { crawlDay, runPlatformCrawl, type CrawlDeps, type CrawlTarget } from "./crawl";
import { crawlDiscoverParams, parseCrawlPage } from "./crawl-tmdb";
import { ARRIVAL_ORIGIN_VALUES, CRAWL_STATUS_VALUES, isArrivalOrigin, isCrawlStatus } from "./origins";

describe("FIL-IDEA42 · platform crawl basics", () => {
  it("is scheduled in vercel.json before watch-providers, with a second call the same day", () => {
    const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as {
      schedules: Record<string, { schedule: string; path: string; requestMethod: string }>;
    };
    assert.deepEqual(vercel.schedules["platform-crawl"], {
      schedule: "30 8 * * *",
      path: "/api/cron/platform-crawl",
      requestMethod: "GET",
    });
    assert.equal(vercel.schedules["platform-crawl-more"]?.schedule, "30 11 * * *");
    assert.ok(vercel.schedules["platform-crawl-more"]?.path.startsWith("/api/cron/platform-crawl?"));
  });

  it("names the crawl day in Mexico City time", () => {
    assert.equal(crawlDay(new Date("2026-12-18T05:59:00Z")), "2026-12-17");
    assert.equal(crawlDay(new Date("2026-12-18T06:00:00Z")), "2026-12-18");
  });

  it("asks TMDB for one platform in Mexico, included in the subscription only", () => {
    const params = crawlDiscoverParams({ providerIds: [9, 119], kind: "SERIES", page: 3 });
    assert.equal(params.with_watch_providers, "9|119");
    assert.equal(params.watch_region, "MX");
    assert.equal(params.with_watch_monetization_types, "flatrate");
    assert.equal(params.page, "3");
  });

  it("reads ids and the page count from a discover page", () => {
    assert.deepEqual(parseCrawlPage({ results: [{ id: 5 }, { id: "x" }, {}, { id: 7 }], total_pages: 12 }), { tmdbIds: [5, 7], totalPages: 12 });
    assert.deepEqual(parseCrawlPage(null), { tmdbIds: [], totalPages: 0 });
  });

  it("knows the three origins and five crawl states", () => {
    assert.deepEqual([...ARRIVAL_ORIGIN_VALUES], ["revision", "estreno", "recorrido"]);
    assert.deepEqual([...CRAWL_STATUS_VALUES], ["running", "complete", "partial", "baseline", "failed"]);
    assert.ok(isArrivalOrigin("estreno") && !isArrivalOrigin("otro") && !isArrivalOrigin(null));
    assert.ok(isCrawlStatus("partial") && !isCrawlStatus("done"));
  });
});

const seed = seeder("fil-i84-3");
// Days years ahead, far from every other suite's rows and from the seed's crawl.
const FIRST = "2041-03-01";
const at = (day: string) => new Date(`${day}T18:00:00Z`);
const TARGETS: CrawlTarget[] = [
  { platform: "NETFLIX", kind: "MOVIE" },
  { platform: "MUBI", kind: "SERIES" },
];
const PAGE_SIZE = 3;

const offer = (providerId: number, name: string) => ({ providerId, name, logoPath: null, logoUrl: null });

/** A fake TMDB: what each target carries today, three ids per page; `rentOnly` titles show up in
 * discover but the title itself only offers rent in Mexico. */
const fakeTmdb = (lists: { netflix: number[]; mubi: number[]; rentOnly?: number[] }, options: { failOnce?: boolean } = {}) => {
  let fail = options.failOnce ?? false;
  const calls: string[] = [];
  const deps: CrawlDeps = {
    fetchPage: async ({ providerIds, kind, page }) => {
      calls.push(`${providerIds[0]}:${kind}:${page}`);
      if (fail) {
        fail = false;
        throw new Error("TMDB respondió 500.");
      }
      const list = providerIds.includes(8) && kind === "MOVIE" ? lists.netflix : providerIds.includes(11) && kind === "SERIES" ? lists.mubi : [];
      return { tmdbIds: list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), totalPages: Math.ceil(list.length / PAGE_SIZE) };
    },
    fetchProviders: async (tmdbId, kind) => {
      if (lists.rentOnly?.includes(tmdbId)) return { link: null, flatrate: [], rent: [offer(8, "Netflix")], buy: [] };
      const flatrate = [
        ...(kind === "MOVIE" && lists.netflix.includes(tmdbId) ? [offer(8, "Netflix")] : []),
        ...(kind === "SERIES" && lists.mubi.includes(tmdbId) ? [offer(11, "MUBI")] : []),
      ];
      return { link: null, flatrate, rent: [], buy: [] };
    },
    fetchTitle: async (tmdbId: number, kind: TitleKind): Promise<TmdbDetails> => ({
      tmdbId,
      name: `Nueva ${kind} ${tmdbId}`,
      originalName: `New ${tmdbId}`,
      originalLanguage: "en",
      year: 2041,
      posterPath: `/fil-i84-3-${tmdbId}.jpg`,
      backdropPath: null,
      overview: "Llegó sola.",
      runtimeMinutes: 100,
      genres: [{ id: 18, name: "Drama" }],
      keywords: [],
      people: [],
      alternateNames: [],
    }),
  };
  return { deps, calls };
};

describeWithDb("FIL-I84-3 · the daily crawl stamps only what is new", () => {
  let nextTmdb = 950_000_000 + Math.floor(Math.random() * 1_000_000);
  const fresh = () => nextTmdb++;
  const film = async (name: string, kind: TitleKind = "MOVIE") => (await seed.film({ name, kind, platforms: [] })).tmdbId;
  const row = async (tmdbId: number, kind: TitleKind = "MOVIE") =>
    (await db.select().from(catalog).where(eq(catalog.id, catalogIdFor(kind, tmdbId))))[0] ?? null;
  const added: string[] = [];
  const run = (day: string, deps: CrawlDeps, extra: { maxPages?: number; budgetMs?: number; clock?: () => number } = {}) =>
    runPlatformCrawl({ now: at(day), budgetMs: extra.budgetMs ?? 60_000, deps, targets: TARGETS, maxPages: extra.maxPages, clock: extra.clock });
  const wipeDays = async () => {
    await db.delete(platformCatalogDays).where(and(gte(platformCatalogDays.day, "2041-01-01"), lt(platformCatalogDays.day, "2042-01-01")));
    await db.delete(platformCrawlRuns).where(and(gte(platformCrawlRuns.day, "2041-01-01"), lt(platformCrawlRuns.day, "2042-01-01")));
  };

  // Titles: e* already in Catalog, n* only on TMDB.
  const ids: Record<string, number> = {};
  before(async () => {
    await wipeDays();
    ids.old = await film("Ya estaba");
    ids.saved = await film("Guardada sin llegada");
    ids.stamped = await film("Llegada de antes");
    ids.series = await film("Serie de siempre", "SERIES");
    await db
      .update(catalog)
      .set({ availableSince: new Date("2041-02-20T12:00:00Z"), arrivalOrigin: "revision" })
      .where(eq(catalog.id, catalogIdFor("MOVIE", ids.stamped)));
    for (const key of ["a", "b", "newMovie", "newSeries", "late", "partialOnly", "slow", "rentOnly"]) ids[key] = fresh();
  });

  after(async () => {
    await wipeDays();
    const extra = ["newMovie", "late", "partialOnly", "slow", "rentOnly"].map((key) => catalogIdFor("MOVIE", ids[key]!));
    await db.delete(catalog).where(inArray(catalog.id, [...extra, catalogIdFor("SERIES", ids.newSeries!), ...added]));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("keeps the first day as a baseline only", async () => {
    const { deps } = fakeTmdb({ netflix: [ids.old!, ids.a!, ids.b!, ids.saved!], mubi: [ids.series!] });
    const result = await run(FIRST, deps);
    assert.equal(result.status, "baseline");
    assert.equal(result.arrivals, 0);
    assert.equal(result.pagesFetched, 3); // Netflix: 2 pages of 3, MUBI series: 1.
    const stored = await db.select().from(platformCatalogDays).where(eq(platformCatalogDays.day, FIRST));
    assert.equal(stored.length, 5);
    assert.equal((await row(ids.saved!))!.availableSince, null);
    assert.equal(await row(ids.a!), null, "a baseline adds nothing to Catalog");
  });

  it("stamps only what is new against the last complete day and adds what Catalog lacked", async () => {
    const day = "2041-03-02";
    const { deps } = fakeTmdb({
      netflix: [ids.old!, ids.a!, ids.b!, ids.newMovie!, ids.stamped!, ids.rentOnly!],
      mubi: [ids.series!, ids.newSeries!],
      rentOnly: [ids.rentOnly!],
    });
    // «saved» left Netflix; «stamped» is new on Netflix but already carries a stamp; «rentOnly»
    // came back from discover but the title itself is only for rent.
    const result = await run(day, deps);
    assert.equal(result.status, "complete");
    assert.equal(result.catalogAdded, 2);
    assert.equal(result.arrivals, 2);

    const movie = (await row(ids.newMovie!))!;
    assert.equal(movie.arrivalOrigin, "recorrido");
    assert.equal(movie.availableSince?.toISOString(), at(day).toISOString());
    assert.equal(movie.name, `Nueva MOVIE ${ids.newMovie}`);
    assert.equal(movie.posterPath, `/fil-i84-3-${ids.newMovie}.jpg`);
    assert.equal(movie.watchProvidersFetchedAt?.toISOString(), at(day).toISOString());
    assert.deepEqual((movie.watchProvidersMx as { flatrate: { providerId: number }[] }).flatrate.map((offer) => offer.providerId), [8]);
    const series = (await row(ids.newSeries!, "SERIES"))!;
    assert.equal(series.arrivalOrigin, "recorrido");
    assert.deepEqual((series.watchProvidersMx as { flatrate: { providerId: number }[] }).flatrate.map((offer) => offer.providerId), [11]);

    const stamped = (await row(ids.stamped!))!;
    assert.equal(stamped.arrivalOrigin, "revision", "an existing origin is never overwritten");
    assert.equal(stamped.availableSince?.toISOString(), "2041-02-20T12:00:00.000Z");
    assert.equal((await row(ids.old!))!.availableSince, null, "a title there yesterday is no arrival");
    assert.equal(await row(ids.a!), null, "a title there yesterday is not added either");
    assert.equal(await row(ids.rentOnly!), null, "a title only for rent is no arrival");

    const linked = await db
      .select({ catalogId: platformCatalogDays.catalogId })
      .from(platformCatalogDays)
      .where(and(eq(platformCatalogDays.day, day), eq(platformCatalogDays.tmdbId, ids.newMovie!)));
    assert.equal(linked[0]?.catalogId, catalogIdFor("MOVIE", ids.newMovie!));
    const older = await db.select().from(platformCatalogDays).where(eq(platformCatalogDays.day, FIRST));
    assert.equal(older.length, 0, "only today stays as the yardstick");

    const again = await run(day, deps);
    assert.deepEqual({ ran: again.ran, status: again.status, arrivals: again.arrivals }, { ran: false, status: "complete", arrivals: 2 });
  });

  it("stamps an existing title without a stamp and stores where it streams today", async () => {
    const day = "2041-03-03";
    const { deps } = fakeTmdb({
      netflix: [ids.old!, ids.a!, ids.b!, ids.newMovie!, ids.stamped!, ids.saved!],
      mubi: [ids.series!, ids.newSeries!],
    });
    const result = await run(day, deps);
    assert.equal(result.status, "complete");
    assert.equal(result.arrivals, 1);
    assert.equal(result.catalogAdded, 0);
    const saved = (await row(ids.saved!))!;
    assert.equal(saved.arrivalOrigin, "recorrido");
    assert.deepEqual((saved.watchProvidersMx as { flatrate: { providerId: number }[] }).flatrate.map((offer) => offer.providerId), [8]);
  });

  it("marks a day cut at the page cap as partial and stamps nothing", async () => {
    const day = "2041-03-04";
    const { deps } = fakeTmdb({
      netflix: [ids.partialOnly!, ids.old!, ids.a!, ids.b!, ids.newMovie!, ids.stamped!, ids.saved!],
      mubi: [ids.series!, ids.newSeries!],
    });
    const result = await run(day, deps, { maxPages: 2 });
    assert.equal(result.status, "partial");
    assert.equal(result.arrivals, 0);
    assert.equal(await row(ids.partialOnly!), null);
    const [stored] = await db.select().from(platformCrawlRuns).where(eq(platformCrawlRuns.day, day));
    assert.equal(stored?.status, "partial");
  });

  it("walks in slices under the time budget, retries after an error and compares with the last complete day", async () => {
    const day = "2041-03-05";
    const { deps, calls } = fakeTmdb(
      { netflix: [ids.old!, ids.a!, ids.b!, ids.newMovie!, ids.stamped!, ids.saved!, ids.late!], mubi: [ids.series!, ids.newSeries!] },
      { failOnce: true },
    );
    const failed = await run(day, deps);
    assert.equal(failed.status, "failed");
    const [failedRow] = await db.select().from(platformCrawlRuns).where(eq(platformCrawlRuns.day, day));
    assert.match(failedRow?.error ?? "", /500/);

    // A clock that jumps 1 s per read: one slice per call with a 1.5 s budget.
    let tick = 0;
    const clock = () => (tick += 1000);
    const first = await run(day, deps, { budgetMs: 1500, clock });
    assert.equal(first.status, "running");
    assert.equal(await row(ids.late!), null, "nothing is stamped before the walk ends");
    let last = first;
    for (let call = 0; call < 10 && last.status === "running"; call += 1) {
      last = await run(day, deps, { budgetMs: 1500, clock });
    }
    assert.equal(last.status, "complete");
    // The 2041-03-04 partial day is no yardstick: 2041-03-03 is, so only «late» is new.
    assert.equal(last.arrivals, 1);
    assert.equal((await row(ids.late!))!.arrivalOrigin, "recorrido");
    assert.equal(new Set(calls).size, 4, "every page fetched once after the failure");
  });

  it("closes a day that never finished as partial when the next day starts", async () => {
    const { deps } = fakeTmdb({ netflix: [ids.slow!], mubi: [] });
    const stuck = await run("2041-03-06", deps, { budgetMs: 0 });
    assert.equal(stuck.status, "running");
    await run("2041-03-07", deps, { budgetMs: 0 });
    const [closed] = await db.select().from(platformCrawlRuns).where(eq(platformCrawlRuns.day, "2041-03-06"));
    assert.equal(closed?.status, "partial");
    assert.equal(await row(ids.slow!), null);
  });
});
