/**
 * FIL-IDEA42 · Recién llegó, que no se pierda nada: where an arrival came from and how a daily
 * platform crawl ended. Client-safe (no DB import) so the /admin card can name them.
 */

/**
 * How `Catalog.availableSince` was stamped. Written once, by whoever stamps first, so one arrival
 * is never counted twice.
 * - `revision`: the daily per-title availability check saw a flatrate MX offer appear.
 * - `estreno`: a title released 4 weeks ago or less was saved already carrying a flatrate offer.
 * - `recorrido`: the daily crawl of each platform's MX catalog found it new against the last complete day.
 */
export const ARRIVAL_ORIGIN_VALUES = ["revision", "estreno", "recorrido"] as const;
export type ArrivalOrigin = (typeof ARRIVAL_ORIGIN_VALUES)[number];

export const ARRIVAL_ORIGIN_LABEL: Record<ArrivalOrigin, string> = {
  revision: "Revisión",
  estreno: "Estreno",
  recorrido: "Recorrido",
};

/**
 * How one day's crawl (`PlatformCrawlRun`) ended.
 * - `running`: started, not finished yet (a later call continues it).
 * - `complete`: every supported platform walked to its last page; its arrivals were stamped.
 * - `partial`: stopped at the page cap or the time budget; stamps nothing.
 * - `baseline`: the first complete day ever; it only stores the snapshot, stamps nothing.
 * - `failed`: stopped by an error (`PlatformCrawlRun.error`); stamps nothing.
 */
export const CRAWL_STATUS_VALUES = ["running", "complete", "partial", "baseline", "failed"] as const;
export type CrawlStatus = (typeof CRAWL_STATUS_VALUES)[number];

export const isArrivalOrigin = (value: unknown): value is ArrivalOrigin =>
  typeof value === "string" && (ARRIVAL_ORIGIN_VALUES as readonly string[]).includes(value);

export const isCrawlStatus = (value: unknown): value is CrawlStatus =>
  typeof value === "string" && (CRAWL_STATUS_VALUES as readonly string[]).includes(value);
