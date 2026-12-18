import { and, count, eq, gte, lte } from "drizzle-orm";
import { catalog, db, platformCrawlRuns } from "@/db";
import { crawlDay } from "./crawl";
import { ARRIVALS_WINDOW_DAYS, crawlReport, summarizeArrivals, type ArrivalsSummary, type CrawlReport } from "./admin-report";

/**
 * FIL-IDEA42 · the data of the «Recién llegó» card in /admin: the 14 days by platform and origin,
 * and how today's crawl went (FIL-I84-5). Counts only.
 */

/**
 * «Llegadas de la semana» (FIL-I75-4): catalog titles whose flatrate MX offer the daily check
 * noticed in the last seven days, the stamp «Recién llegó» reads. null when it cannot be read.
 */
export const loadWeekArrivals = async (now: Date = new Date()): Promise<number | null> => {
  const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  try {
    const [row] = await db
      .select({ value: count() })
      .from(catalog)
      .where(and(gte(catalog.availableSince, since), lte(catalog.availableSince, now)));
    return Number(row?.value ?? 0);
  } catch {
    return null;
  }
};

export type ArrivalsReport = {
  /** null when the catalog could not be read. */
  arrivals: ArrivalsSummary | null;
  /** null when the crawl table could not be read (migration not applied yet). */
  crawl: CrawlReport | null;
  /** Today's crawl day, `YYYY-MM-DD` in Mexico City time. */
  day: string;
};

const loadArrivalsSummary = async (now: Date): Promise<ArrivalsSummary | null> => {
  const since = new Date(now.getTime() - ARRIVALS_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  try {
    const rows = await db
      .select({
        availableSince: catalog.availableSince,
        arrivalOrigin: catalog.arrivalOrigin,
        watchProvidersMx: catalog.watchProvidersMx,
      })
      .from(catalog)
      .where(and(gte(catalog.availableSince, since), lte(catalog.availableSince, now)));
    return summarizeArrivals(rows, now);
  } catch {
    return null;
  }
};

const loadTodayCrawl = async (day: string): Promise<CrawlReport | null> => {
  try {
    const [run] = await db
      .select({
        status: platformCrawlRuns.status,
        pagesFetched: platformCrawlRuns.pagesFetched,
        titlesSeen: platformCrawlRuns.titlesSeen,
        arrivals: platformCrawlRuns.arrivals,
        catalogAdded: platformCrawlRuns.catalogAdded,
        error: platformCrawlRuns.error,
      })
      .from(platformCrawlRuns)
      .where(eq(platformCrawlRuns.day, day))
      .limit(1);
    return crawlReport(run ?? null);
  } catch {
    return null;
  }
};

/** Everything the /admin card shows. Each half fails on its own. */
export const loadArrivalsReport = async (now: Date = new Date()): Promise<ArrivalsReport> => {
  const day = crawlDay(now);
  const [arrivals, crawl] = await Promise.all([loadArrivalsSummary(now), loadTodayCrawl(day)]);
  return { arrivals, crawl, day };
};
