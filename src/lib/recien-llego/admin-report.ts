import type { Platform } from "@/db/enums";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { matchWatchProviderPlatform } from "@/lib/streaming-platforms";
import { parseStoredWatchProviders } from "@/lib/watch-providers";
import {
  ARRIVAL_ORIGIN_LABEL,
  ARRIVAL_ORIGIN_VALUES,
  isArrivalOrigin,
  isCrawlStatus,
  type ArrivalOrigin,
  type CrawlStatus,
} from "./origins";

/**
 * FIL-I84-5 · the numbers of the «Recién llegó» card in /admin, as pure functions over rows the
 * loader (`admin-arrivals.ts`) reads: arrivals of the last 14 days by platform and by origin, and
 * how today's platform crawl ended. Counts only.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
export const ARRIVALS_WINDOW_DAYS = 14;

export type ArrivalRow = {
  availableSince: Date | null;
  arrivalOrigin: string | null;
  watchProvidersMx: unknown;
};

export type ArrivalsSummary = {
  /** Arrivals stamped in the last 14 days. */
  total: number;
  /** Of those, the ones of the last 7 days (FIL-I75-4's number). */
  week: number;
  /** A title on two platforms counts once on each; most arrivals first. */
  byPlatform: Array<{ platform: Platform; label: string; count: number }>;
  /** Arrivals whose flatrate offers name none of Filmia's platforms. */
  withoutPlatform: number;
  /** Every origin, in order; «Sin origen» (stamped before the column existed) only when there is one. */
  byOrigin: Array<{ origin: ArrivalOrigin | null; label: string; count: number }>;
};

export const summarizeArrivals = (rows: ArrivalRow[], now: Date = new Date()): ArrivalsSummary => {
  const since = now.getTime() - ARRIVALS_WINDOW_DAYS * DAY_MS;
  const weekSince = now.getTime() - 7 * DAY_MS;
  const platforms = new Map<Platform, number>();
  const origins = new Map<ArrivalOrigin | null, number>();
  let total = 0;
  let week = 0;
  let withoutPlatform = 0;

  for (const row of rows) {
    const at = row.availableSince?.getTime();
    if (at == null || at < since || at > now.getTime()) continue;
    total += 1;
    if (at >= weekSince) week += 1;

    const origin = isArrivalOrigin(row.arrivalOrigin) ? row.arrivalOrigin : null;
    origins.set(origin, (origins.get(origin) ?? 0) + 1);

    const found = new Set<Platform>();
    for (const offer of parseStoredWatchProviders(row.watchProvidersMx)?.flatrate ?? []) {
      const platform = matchWatchProviderPlatform(offer);
      if (platform) found.add(platform);
    }
    if (found.size === 0) withoutPlatform += 1;
    for (const platform of found) platforms.set(platform, (platforms.get(platform) ?? 0) + 1);
  }

  const byPlatform = [...platforms]
    .map(([platform, count]) => ({ platform, label: PLATFORM_SERVICE_LABEL[platform], count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "es"));

  const byOrigin: ArrivalsSummary["byOrigin"] = ARRIVAL_ORIGIN_VALUES.map((origin) => ({
    origin,
    label: ARRIVAL_ORIGIN_LABEL[origin],
    count: origins.get(origin) ?? 0,
  }));
  const unknown = origins.get(null) ?? 0;
  if (unknown > 0) byOrigin.push({ origin: null, label: "Sin origen", count: unknown });

  return { total, week, byPlatform, withoutPlatform, byOrigin };
};

export type CrawlRunRow = {
  status: string;
  pagesFetched: number;
  titlesSeen: number;
  arrivals: number;
  catalogAdded: number;
  error: string | null;
};

export type CrawlReport = {
  /** `none`: no crawl row for today, the crawl did not run. */
  state: CrawlStatus | "none";
  label: string;
  tone: "ok" | "warn" | "danger";
  arrivals: number;
  catalogAdded: number;
  titlesSeen: number;
  error: string | null;
};

const CRAWL_LABEL: Record<CrawlReport["state"], { label: string; tone: CrawlReport["tone"] }> = {
  complete: { label: "Completo", tone: "ok" },
  baseline: { label: "Base del primer día", tone: "ok" },
  partial: { label: "Parcial", tone: "warn" },
  running: { label: "En curso", tone: "warn" },
  failed: { label: "Falló", tone: "danger" },
  none: { label: "No corrió", tone: "danger" },
};

/** How today's crawl ended; null (no row) or an unknown status reads as «No corrió». */
export const crawlReport = (run: CrawlRunRow | null): CrawlReport => {
  const state: CrawlReport["state"] = run && isCrawlStatus(run.status) ? run.status : "none";
  const counted = state === "none" ? null : run;
  return {
    state,
    ...CRAWL_LABEL[state],
    arrivals: counted?.arrivals ?? 0,
    catalogAdded: counted?.catalogAdded ?? 0,
    titlesSeen: counted?.titlesSeen ?? 0,
    error: counted?.error ?? null,
  };
};
