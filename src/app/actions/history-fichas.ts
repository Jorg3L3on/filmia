"use server";

import {
  clearFichas,
  parseOpenedFicha,
  parseRecentFicha,
  removeFicha,
  restoreFichas,
} from "@/lib/history/fichas";
import type { RecentFicha } from "@/lib/history/types";
import { getLiveSessionUser } from "@/lib/session";

/**
 * «Abriste hace poco» (FIL-I81-2). History never breaks a ficha or Buscar: without a session or
 * on a database error these answer quietly; the row is a convenience, not a record.
 */
const signedInUserId = async () => (await getLiveSessionUser())?.id ?? null;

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
