/**
 * FIL-IDEA42 · the daily crawl of each supported platform's MX catalog (TMDB discover). Step 1 is the
 * skeleton: the cron is scheduled and answers, but walks nothing. Step 3 fills `runPlatformCrawl` in:
 * page through each platform under `budgetMs`, store `PlatformCatalogDay`, compare with the last
 * complete day and stamp what is new with origin `recorrido` (first complete day: baseline only;
 * a partial day stamps nothing).
 */

export type PlatformCrawlResult = {
  /** Crawl day, `YYYY-MM-DD` in Mexico City time. */
  day: string;
  /** False while the crawl is not built: nothing was fetched and nothing was written. */
  ran: boolean;
  pagesFetched: number;
  arrivals: number;
  catalogAdded: number;
};

/** The crawl day for an instant: the calendar date in Mexico City (no DST since 2022). */
export const crawlDay = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

export const runPlatformCrawl = async (options: { now?: Date; budgetMs: number }): Promise<PlatformCrawlResult> => ({
  day: crawlDay(options.now),
  ran: false,
  pagesFetched: 0,
  arrivals: 0,
  catalogAdded: 0,
});
