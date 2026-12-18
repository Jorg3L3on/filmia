import { and, desc, eq, sql } from "drizzle-orm";
import { db, openedFichas } from "@/db";
import type { TitleKind } from "@/db/enums";
import { HISTORY_ROW_SIZE, type RecentFicha } from "@/lib/history/types";

/**
 * «Abriste hace poco» (FIL-I81-2): every ficha a person opens, in their library or not, is kept
 * in `OpenedFicha` (one row per title; opening it again moves `openedAt`). Buscar shows the
 * newest `HISTORY_ROW_SIZE`; a few more are kept so removing one lets the next one in.
 */
export const HISTORY_KEEP = 30;

/** What a ficha tells the history when it opens. */
export type OpenedFichaInput = Omit<RecentFicha, "openedAt">;

const KINDS: readonly TitleKind[] = ["MOVIE", "SERIES"];
const NAME_MAX = 300;

/** Checks what a client sent (a server action's input is untrusted); null when it is not a ficha. */
export const parseOpenedFicha = (value: unknown): OpenedFichaInput | null => {
  if (!value || typeof value !== "object") {
    return null;
  }
  const raw = value as Record<string, unknown>;
  const kind = KINDS.find((candidate) => candidate === raw.kind);
  const tmdbId = raw.tmdbId;
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, NAME_MAX) : "";
  if (!kind || typeof tmdbId !== "number" || !Number.isSafeInteger(tmdbId) || tmdbId <= 0 || !name) {
    return null;
  }
  const posterPath = typeof raw.posterPath === "string" && raw.posterPath.startsWith("/") ? raw.posterPath.slice(0, NAME_MAX) : null;
  const year = typeof raw.year === "number" && Number.isInteger(raw.year) && raw.year > 1800 && raw.year < 3000 ? raw.year : null;
  return { kind, tmdbId, name, posterPath, year };
};

/** Same check for a ficha being put back by «Deshacer»: it also carries when it was opened. */
export const parseRecentFicha = (value: unknown): RecentFicha | null => {
  const ficha = parseOpenedFicha(value);
  const openedAt = value && typeof value === "object" ? (value as Record<string, unknown>).openedAt : null;
  if (!ficha || typeof openedAt !== "string" || Number.isNaN(Date.parse(openedAt))) {
    return null;
  }
  return { ...ficha, openedAt: new Date(openedAt).toISOString() };
};

const toRecent = (row: typeof openedFichas.$inferSelect): RecentFicha => ({
  kind: row.kind,
  tmdbId: row.tmdbId,
  name: row.name,
  posterPath: row.posterPath,
  year: row.year,
  openedAt: row.openedAt.toISOString(),
});

/** The person's fichas, newest first (`limit` of them). */
const listFichas = async (userId: string, limit: number) => {
  const rows = await db
    .select()
    .from(openedFichas)
    .where(eq(openedFichas.userId, userId))
    .orderBy(desc(openedFichas.openedAt), desc(openedFichas.tmdbId))
    .limit(limit);
  return rows.map(toRecent);
};

/** «Abriste hace poco»: the newest `HISTORY_ROW_SIZE` fichas the person opened. */
export const getRecentFichas = async (userId: string): Promise<RecentFicha[]> => listFichas(userId, HISTORY_ROW_SIZE);

/** Drops what is past the newest `HISTORY_KEEP`, so the table never grows per person. */
const trimFichas = async (userId: string) => {
  await db.execute(sql`
    DELETE FROM "OpenedFicha" AS old
    WHERE old."userId" = ${userId}
      AND (old."kind", old."tmdbId") NOT IN (
        SELECT keep."kind", keep."tmdbId" FROM "OpenedFicha" AS keep
        WHERE keep."userId" = ${userId}
        ORDER BY keep."openedAt" DESC, keep."tmdbId" DESC
        LIMIT ${HISTORY_KEEP}
      )
  `);
};

/** Notes that the person opened this ficha now (or moves it to the front when it was there). */
export const recordFicha = async (userId: string, ficha: OpenedFichaInput, at: Date = new Date()) => {
  await db
    .insert(openedFichas)
    .values({ userId, ...ficha, openedAt: at })
    .onConflictDoUpdate({
      target: [openedFichas.userId, openedFichas.kind, openedFichas.tmdbId],
      set: { name: ficha.name, posterPath: ficha.posterPath, year: ficha.year, openedAt: at },
    });
  await trimFichas(userId);
};

/** The ✕ on one poster: forgets that ficha. */
export const removeFicha = async (userId: string, kind: TitleKind, tmdbId: number) => {
  await db
    .delete(openedFichas)
    .where(and(eq(openedFichas.userId, userId), eq(openedFichas.kind, kind), eq(openedFichas.tmdbId, tmdbId)));
};

/** «Borrar»: empties the row. Answers every ficha it forgot, so «Deshacer» can put them back. */
export const clearFichas = async (userId: string): Promise<RecentFicha[]> => {
  const removed = await db.delete(openedFichas).where(eq(openedFichas.userId, userId)).returning();
  return removed.map(toRecent).sort((a, b) => b.openedAt.localeCompare(a.openedAt));
};

/**
 * «Deshacer»: puts forgotten fichas back with the moment they were opened, so they return to
 * their place. A ficha opened again in the meantime keeps its newer moment.
 */
export const restoreFichas = async (userId: string, fichas: RecentFicha[]) => {
  if (fichas.length === 0) {
    return;
  }
  await db
    .insert(openedFichas)
    .values(fichas.slice(0, HISTORY_KEEP).map((ficha) => ({ userId, ...ficha, openedAt: new Date(ficha.openedAt) })))
    .onConflictDoNothing();
  await trimFichas(userId);
};
