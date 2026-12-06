import { asc, count, eq, gt } from "drizzle-orm";
import { appSetting, catalog, db } from "@/db";
import { catalogTitlePatch } from "@/lib/catalog-enrich-core";
import {
  parseTitleBackfillState,
  runTitleBackfillPass,
  type CatalogTitleRow,
  type TitleBackfillState,
} from "@/lib/catalog-title-backfill";
import { getTmdbDetails } from "@/lib/tmdb";

/** AppSetting row that holds the production pass's place (FIL-70). */
export const TITLE_BACKFILL_SETTING = "catalog-title-backfill";

const asNames = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const readState = async () => {
  const [row] = await db
    .select({ value: appSetting.value })
    .from(appSetting)
    .where(eq(appSetting.key, TITLE_BACKFILL_SETTING))
    .limit(1);
  return parseTitleBackfillState(row?.value);
};

const saveState = async (state: TitleBackfillState) => {
  const now = new Date();
  await db
    .insert(appSetting)
    .values({ key: TITLE_BACKFILL_SETTING, value: state, updatedAt: now })
    .onConflictDoUpdate({ target: appSetting.key, set: { value: state, updatedAt: now } });
};

const loadAfter = async (cursor: string | null, limit: number): Promise<CatalogTitleRow[]> => {
  const rows = await db
    .select({
      id: catalog.id,
      tmdbId: catalog.tmdbId,
      kind: catalog.kind,
      name: catalog.name,
      originalName: catalog.originalName,
      alternateNames: catalog.alternateNames,
    })
    .from(catalog)
    .where(cursor == null ? undefined : gt(catalog.id, cursor))
    .orderBy(asc(catalog.id))
    .limit(limit);
  return rows.map((row) => ({ ...row, alternateNames: asNames(row.alternateNames) }));
};

const countAfter = async (cursor: string | null) => {
  const [row] = await db
    .select({ left: count() })
    .from(catalog)
    .where(cursor == null ? undefined : gt(catalog.id, cursor));
  return Number(row?.left ?? 0);
};

/**
 * Daily production backfill of Mexican + original titles (FIL-70): the same patch as
 * `npm run db:backfill-titles` (FIL-I48-1), run by production itself so nobody connects
 * to the database. `budgetMs` keeps the run inside the function's maxDuration.
 */
export const runCatalogTitleBackfillCron = async ({
  budgetMs,
  pauseMs = 100,
  now = () => Date.now(),
  resolve = async (row: CatalogTitleRow) => catalogTitlePatch(await getTmdbDetails(row.tmdbId, row.kind)),
}: {
  budgetMs: number;
  pauseMs?: number;
  now?: () => number;
  resolve?: (row: CatalogTitleRow) => Promise<ReturnType<typeof catalogTitlePatch>>;
}) =>
  runTitleBackfillPass({
    state: await readState(),
    loadAfter,
    countAfter,
    saveState,
    resolve,
    write: async (row, patch) => {
      await db.update(catalog).set(patch).where(eq(catalog.id, row.id));
    },
    sleep,
    now,
    budgetMs,
    pauseMs,
  });
