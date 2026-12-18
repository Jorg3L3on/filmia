"use server";

import { and, eq } from "drizzle-orm";
import { catalog, db, titles } from "@/db";
import {
  clearFichas,
  parseOpenedFicha,
  parseRecentFicha,
  recordFicha,
  removeFicha,
  restoreFichas,
  type OpenedFichaInput,
} from "@/lib/history/fichas";
import type { RecentFicha } from "@/lib/history/types";
import { getLiveSessionUser } from "@/lib/session";

/**
 * «Abriste hace poco» (FIL-I81-2). History never breaks a ficha or Buscar: without a session or
 * on a database error these answer quietly; the row is a convenience, not a record.
 */
const signedInUserId = async () => (await getLiveSessionUser())?.id ?? null;

/** The person's own Title as a ficha (their ficha page knows only its id). */
const fichaOfTitle = async (userId: string, titleId: string): Promise<OpenedFichaInput | null> => {
  const [row] = await db
    .select({ kind: catalog.kind, tmdbId: catalog.tmdbId, name: catalog.name, posterPath: catalog.posterPath, year: catalog.year })
    .from(titles)
    .innerJoin(catalog, eq(titles.catalogId, catalog.id))
    .where(and(eq(titles.id, titleId), eq(titles.userId, userId)))
    .limit(1);
  return row ? parseOpenedFicha(row) : null;
};

/**
 * Notes that the signed-in person opened a ficha: their own (`titleId`) or the preview of a title
 * outside their library (the ficha as it showed).
 */
export const recordOpenedFicha = async (opened: { titleId: string } | OpenedFichaInput): Promise<void> => {
  try {
    const userId = await signedInUserId();
    if (!userId) {
      return;
    }
    const ficha =
      "titleId" in opened && typeof opened.titleId === "string" ? await fichaOfTitle(userId, opened.titleId) : parseOpenedFicha(opened);
    if (ficha) {
      await recordFicha(userId, ficha);
    }
  } catch (error) {
    console.error("[history] recordOpenedFicha failed", error);
  }
};

/** The ✕ on one poster. */
export const forgetOpenedFicha = async (ficha: Pick<RecentFicha, "kind" | "tmdbId">): Promise<{ ok: boolean }> => {
  const userId = await signedInUserId();
  const parsed = parseOpenedFicha({ ...ficha, name: "x" });
  if (!userId || !parsed) {
    return { ok: false };
  }
  try {
    await removeFicha(userId, parsed.kind, parsed.tmdbId);
    return { ok: true };
  } catch (error) {
    console.error("[history] forgetOpenedFicha failed", error);
    return { ok: false };
  }
};

/** «Borrar»: empties the row; answers what it forgot for «Deshacer». */
export const clearOpenedFichas = async (): Promise<{ ok: boolean; removed: RecentFicha[] }> => {
  const userId = await signedInUserId();
  if (!userId) {
    return { ok: false, removed: [] };
  }
  try {
    return { ok: true, removed: await clearFichas(userId) };
  } catch (error) {
    console.error("[history] clearOpenedFichas failed", error);
    return { ok: false, removed: [] };
  }
};

/** «Deshacer» after the ✕ or «Borrar»: puts the fichas back where they were. */
export const restoreOpenedFichas = async (fichas: RecentFicha[]): Promise<{ ok: boolean }> => {
  const userId = await signedInUserId();
  if (!userId || !Array.isArray(fichas)) {
    return { ok: false };
  }
  const valid = fichas.map(parseRecentFicha).filter((ficha): ficha is RecentFicha => ficha !== null);
  try {
    await restoreFichas(userId, valid);
    return { ok: true };
  } catch (error) {
    console.error("[history] restoreOpenedFichas failed", error);
    return { ok: false };
  }
};
