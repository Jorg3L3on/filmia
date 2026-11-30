import { and, count, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { catalog, db, titles } from "@/db";
import { readAppSettings, writeAppSetting } from "@/lib/ai/store";
import { holdout } from "@/lib/lab/holdout";
import { LAB_RANKINGS, LAB_SESSIONS, labRankingLabels } from "@/lib/lab/rankings";
import { lecturaRanker } from "@/lib/lab/lectura-ranker";
import { engineSessionFactory } from "@/lib/lab/session-model";
import { simulate } from "@/lib/lab/simulate";
import { loadFeatureSpace } from "@/lib/lectura/store";
import { LAB_MIN_SAVED, LAB_REPORT_VERSION, LAB_SETTING, RankingTally, parseLabReport, type LabReport } from "@/lib/lab/report";
import type { LabEvidence, LabTitle } from "@/lib/lab/types";

/**
 * FIL-I65-1 · the lab over the database: every account with enough saved titles, every
 * registered ranking, counts only. Runs inside production from /admin and locally from
 * `npm run lab`; nothing it reads leaves the function except the counts.
 */

/** Stops taking new accounts after this long, so the admin action ends inside the function budget. */
export const LAB_BUDGET_MS = 45_000;

const TITLE_COLUMNS = {
  id: catalog.id,
  imdbRating: catalog.imdbRating,
  imdbVotes: catalog.imdbVotes,
  year: catalog.year,
  runtimeMinutes: catalog.runtimeMinutes,
} as const;

/** Saved = in the library, not watched, not a series in progress or dropped. */
const isSavedRow = (row: { watchedAt: Date | null; seriesStatus: string | null }) => row.watchedAt == null && row.seriesStatus == null;

/** Accounts with at least `minSaved` saved titles (all of them, or only `userIds`). */
export const labAccounts = async (minSaved = LAB_MIN_SAVED, userIds?: readonly string[]) => {
  const rows = await db
    .select({ userId: titles.userId, saved: count() })
    .from(titles)
    .where(and(isNull(titles.watchedAt), isNull(titles.seriesStatus), userIds ? inArray(titles.userId, [...userIds]) : undefined))
    .groupBy(titles.userId);
  return rows.filter((row) => row.saved >= minSaved).map((row) => row.userId).sort();
};

/** Every catalog title with a poster: what a ranking may show. */
export const loadLabCatalog = async (): Promise<LabTitle[]> =>
  db.select(TITLE_COLUMNS).from(catalog).where(isNotNull(catalog.posterPath));

/** One person's library as evidence, and the catalog facts of each of its titles. */
export const loadLabLibrary = async (userId: string) => {
  const rows = await db
    .select({
      ...TITLE_COLUMNS,
      rating: titles.rating,
      impliedRating: titles.impliedRating,
      watchedAt: titles.watchedAt,
      seriesStatus: titles.seriesStatus,
    })
    .from(titles)
    .innerJoin(catalog, eq(catalog.id, titles.catalogId))
    .where(eq(titles.userId, userId));
  const library: LabEvidence[] = rows.map((row) => ({
    id: row.id,
    saved: isSavedRow(row),
    rating: row.rating ?? row.impliedRating,
    implied: row.rating == null && row.impliedRating != null,
  }));
  const libraryTitles = new Map<string, LabTitle>(
    rows.map((row) => [row.id, { id: row.id, imdbRating: row.imdbRating, imdbVotes: row.imdbVotes, year: row.year, runtimeMinutes: row.runtimeMinutes }]),
  );
  return { library, libraryTitles };
};

export type LabRunOptions = {
  now?: Date;
  userIds?: readonly string[];
  minSaved?: number;
  budgetMs?: number;
};

/** Runs every ranking over every account and returns the counts. Does not store them. */
export const runLab = async (options: LabRunOptions = {}): Promise<LabReport> => {
  const started = Date.now();
  const now = options.now ?? new Date();
  const minSaved = options.minSaved ?? LAB_MIN_SAVED;
  const budget = options.budgetMs ?? LAB_BUDGET_MS;
  const [accounts, everything] = await Promise.all([labAccounts(minSaved, options.userIds), loadLabCatalog()]);
  const tallies = LAB_RANKINGS.map((ranking) => new RankingTally(ranking.id, ranking.label));
  const sessionTallies = LAB_SESSIONS.map((session) => new RankingTally(session.id, session.label));
  const { space } = await loadFeatureSpace();
  const factory = engineSessionFactory(space);
  let tested = 0;
  let poolTotal = 0;
  for (const userId of accounts) {
    if (Date.now() - started > budget) break;
    const { library, libraryTitles } = await loadLabLibrary(userId);
    const pool = everything.filter((title) => !libraryTitles.has(title.id));
    const input = { library, libraryTitles, pool };
    const base = await lecturaRanker();
    for (const [index, ranking] of LAB_RANKINGS.entries()) {
      const ranker = ranking.id === base.id ? base : await ranking.forAccount(userId, now);
      const started = Date.now();
      tallies[index]!.add(await holdout(input, ranker));
      if (process.env.LAB_TIMING) console.info(`[laboratorio] ${ranking.id} ${Date.now() - started} ms`);
    }
    for (const [index, session] of LAB_SESSIONS.entries()) {
      const started = Date.now();
      const steps = await simulate(input, base, factory, { answers: session.answers, noise: session.noise, seed: `${session.id}:${userId}` });
      if (process.env.LAB_TIMING) console.info(`[laboratorio] ${session.id} ${Date.now() - started} ms`);
      sessionTallies[index]!.add(steps[session.answers]!);
    }
    tested += 1;
    poolTotal += pool.length;
  }
  return {
    version: LAB_REPORT_VERSION,
    ranAt: now.toISOString(),
    ms: Date.now() - started,
    accounts: tested,
    skipped: accounts.length - tested,
    poolSize: tested === 0 ? 0 : Math.round(poolTotal / tested),
    minSaved,
    rankings: [...tallies, ...sessionTallies].map((tally) => tally.row()),
  };
};

/** Stores a report in AppSetting `lab.last`, refusing anything that is not counts only. */
export const storeLabReport = async (report: LabReport) => {
  if (!parseLabReport(report, labRankingLabels())) throw new Error("El informe del laboratorio no es solo conteos.");
  await writeAppSetting(LAB_SETTING, report);
};

/** The last stored report, or null. */
export const readLabReport = async (): Promise<LabReport | null> =>
  parseLabReport((await readAppSettings([LAB_SETTING])).get(LAB_SETTING), labRankingLabels());
