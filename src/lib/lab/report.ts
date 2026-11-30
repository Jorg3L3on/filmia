import { emptyCounts, medianOf, mergeCounts } from "@/lib/lab/holdout";
import type { RankCounts } from "@/lib/lab/types";

/**
 * FIL-I65-1 · what the lab keeps and shows: counts per ranking over every tested account, never
 * a title, a name, an email or an id. `isCountsOnly` is the guard every stored report passes.
 */

export const LAB_SETTING = "lab.last";
export const LAB_REPORT_VERSION = 1;
/** An account is tested from this many saved titles. */
export const LAB_MIN_SAVED = 20;

export type LabRankingRow = {
  id: string;
  label: string;
  accounts: number;
  hidden: number;
  top3: number;
  top10: number;
  firstScreen: number;
  top50: number;
  medianRank: number | null;
};

export type LabReport = {
  version: typeof LAB_REPORT_VERSION;
  ranAt: string;
  ms: number;
  /** Accounts with at least LAB_MIN_SAVED saved titles. */
  accounts: number;
  /** Accounts left out because the time budget ran out. */
  skipped: number;
  /** Average pool size (titles each ranking ordered per fold). */
  poolSize: number;
  minSaved: number;
  rankings: LabRankingRow[];
};

/** Accumulates one ranking's counts over accounts. */
export class RankingTally {
  readonly counts = emptyCounts();
  accounts = 0;
  constructor(
    readonly id: string,
    readonly label: string,
  ) {}
  add(counts: RankCounts) {
    if (counts.hidden === 0) return;
    this.accounts += 1;
    mergeCounts(this.counts, counts);
  }
  row(): LabRankingRow {
    const { hidden, top3, top10, top24, top50, ranks } = this.counts;
    return { id: this.id, label: this.label, accounts: this.accounts, hidden, top3, top10, firstScreen: top24, top50, medianRank: medianOf(ranks) };
  }
}

const ROW_KEYS = ["id", "label", "accounts", "hidden", "top3", "top10", "firstScreen", "top50", "medianRank"] as const;
const REPORT_KEYS = ["version", "ranAt", "ms", "accounts", "skipped", "poolSize", "minSaved", "rankings"] as const;
const SAFE_TEXT = /^[\p{L}\p{N} +·.,()«»:-]{1,60}$/u;
const sameKeys = (value: object, keys: readonly string[]) =>
  Object.keys(value).length === keys.length && keys.every((key) => key in value);
const isCount = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0;

/**
 * True when a report holds counts only: the fixed keys, numbers, the ranking's id and label from
 * the code, and a timestamp. Anything else (a title, an email, a catalog id) fails it.
 */
export const isCountsOnly = (value: unknown, knownRankings: ReadonlyMap<string, string>): value is LabReport => {
  if (!value || typeof value !== "object" || Array.isArray(value) || !sameKeys(value, REPORT_KEYS)) return false;
  const report = value as Record<string, unknown>;
  if (report.version !== LAB_REPORT_VERSION) return false;
  if (typeof report.ranAt !== "string" || Number.isNaN(Date.parse(report.ranAt)) || report.ranAt.length > 30) return false;
  if (!["ms", "accounts", "skipped", "poolSize", "minSaved"].every((key) => isCount(report[key]))) return false;
  if (!Array.isArray(report.rankings)) return false;
  return report.rankings.every((row) => {
    if (!row || typeof row !== "object" || !sameKeys(row, ROW_KEYS)) return false;
    const entry = row as Record<string, unknown>;
    if (typeof entry.id !== "string" || knownRankings.get(entry.id) !== entry.label) return false;
    if (typeof entry.label !== "string" || !SAFE_TEXT.test(entry.label)) return false;
    if (entry.medianRank !== null && !isCount(entry.medianRank)) return false;
    return ["accounts", "hidden", "top3", "top10", "firstScreen", "top50"].every((key) => isCount(entry[key]));
  });
};

/** The stored report, or null when it is missing or not counts only. */
export const parseLabReport = (value: unknown, knownRankings: ReadonlyMap<string, string>): LabReport | null =>
  isCountsOnly(value, knownRankings) ? value : null;
