"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { catalog, db, listItems, titles } from "@/db";
import { undoSeenFromParaTi, seenFromParaTi, type ParaTiResult } from "@/app/actions/para-ti";
import { DomainError } from "@/lib/domain-error";
import { anotarVistas, borrarSenal, borrarSenales, setDescanso, setGusto } from "@/lib/filas/senales";
import { buscarFila, buscarFilas, filtroDe, loadSets, rehacerFilas } from "@/lib/filas/store";
import { EMPEZAR_MIN, type Fila } from "@/lib/filas/types";
import { mexicoDay } from "@/lib/pide/day";
import { parseTitleKey } from "@/lib/pide/engine";
import { VISTE_RATING } from "@/lib/piezas/core";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { runPool } from "@/lib/run-pool";
import { requireUserId } from "@/lib/session";
import { createListFor } from "@/lib/list-writes";
import { ensureOwnTitleFor, setImpliedRatingFor } from "@/lib/title-writes";

/**
 * What Para ti's rows write, for the signed-in person only. A row is named by its key and read back
 * from the person's own stored rows, so its theme and its titles never come from the browser.
 */

const GONE = "Esa fila ya cambió. Vuelve a abrir Para ti.";
const isKey = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 120;

export type DichoDeFila = "mas" | "menos" | "descansa";

/** What a row is about: its own theme, never the whole family unless it has nothing else. */
const temaDe = (fila: Fila) => fila.temas[0] ?? fila.key;

/** «Más de esto», «Menos de esto», «Descansar esta fila», and their «Deshacer». */
export const decirDeFila = async (key: string, dicho: DichoDeFila, undo = false): Promise<ParaTiResult> => {
  const userId = await requireUserId();
  const fila = isKey(key) ? await buscarFila(userId, key) : null;
  if (!fila || !["mas", "menos", "descansa"].includes(dicho)) return { ok: false, error: GONE };
  if (dicho === "descansa") await setDescanso(userId, fila.key, fila.title, !undo);
  else await setGusto(userId, temaDe(fila), fila.title, undo ? 0 : dicho === "mas" ? 1 : -1);
  return { ok: true };
};

export type ListaDeFila = { ok: true; listId: string; name: string } | { ok: false; error: string };

/** «Guardar como lista»: a list of the person's own with the row's titles, in the same order. */
export const guardarFilaComoLista = async (key: string): Promise<ListaDeFila> => {
  const userId = await requireUserId();
  const fila = isKey(key) ? await buscarFila(userId, key) : null;
  if (!fila || fila.ids.length === 0) return { ok: false, error: GONE };
  const base = (fila.familia === "porque" ? `Si te gustó ${fila.title}` : fila.title).slice(0, 48);
  let made: { listId: string; name: string } | null = null;
  for (let index = 1; index <= 9 && !made; index++) {
    try {
      made = await createListFor(userId, { name: index === 1 ? base : `${base} ${index}` });
    } catch (error) {
      if (!(error instanceof DomainError) || index === 9) return { ok: false, error: error instanceof DomainError ? error.message : "No pudimos guardar la lista." };
    }
  }
  const { listId, name } = made!;
  const rows = await db.select({ id: catalog.id, tmdbId: catalog.tmdbId, kind: catalog.kind, name: catalog.name, year: catalog.year, posterPath: catalog.posterPath }).from(catalog).where(inArray(catalog.id, fila.ids));
  await runPool(rows, 6, async ({ tmdbId, kind, name: title, year, posterPath }) => void (await ensureOwnTitleFor(userId, { tmdbId, kind, name: title, year, posterPath })));
  const there = new Set(rows.map((row) => row.id));
  await db
    .insert(listItems)
    .values(fila.ids.filter((id) => there.has(id)).map((catalogId, position) => ({ listId, catalogId, addedByUserId: userId, position })))
    .onConflictDoNothing();
  refreshAfterSave();
  return { ok: true, listId, name };
};

export type RespuestaVista = "liked" | "meh" | "no";
export type PreguntaResult = { ok: true; titleId: string | null; created: boolean } | { ok: false; error: string };

/** «¿Ya la viste?»: liked, not much, or not seen. Asked once. */
export const responderVista = async (key: string, answer: RespuestaVista): Promise<PreguntaResult> => {
  const userId = await requireUserId();
  if (!parseTitleKey(key) || !["liked", "meh", "no"].includes(answer)) return { ok: false, error: "No encontramos ese título." };
  let seen: { titleId: string; created: boolean } | null = null;
  if (answer !== "no") {
    const result = await seenFromParaTi(key);
    if (!result.ok) return result;
    seen = result;
    await setImpliedRatingFor(userId, result.titleId, answer);
  }
  await setGusto(userId, `preg:${key}`, "¿Ya la viste?", 0);
  return { ok: true, titleId: seen?.titleId ?? null, created: seen?.created ?? false };
};

export const deshacerVista = async (key: string, titleId: string | null, created: boolean): Promise<ParaTiResult> => {
  const userId = await requireUserId();
  if (!parseTitleKey(key)) return { ok: false, error: "No encontramos ese título." };
  await borrarSenal(userId, `preg:${key}`);
  if (!titleId) return { ok: true };
  if (typeof titleId !== "string" || titleId.length > 64) return { ok: false, error: "No encontramos ese título." };
  await db.update(titles).set({ impliedRating: null }).where(and(eq(titles.id, titleId), eq(titles.userId, userId), isNull(titles.rating)));
  return undoSeenFromParaTi(titleId, created === true);
};

/** Rows that were on screen. Three days in a row untouched and a row rests by itself. */
export const anotarFilas = async (rows: Array<{ key: string; touched: boolean }>): Promise<void> => {
  const userId = await requireUserId();
  const wanted = (Array.isArray(rows) ? rows : []).filter((row) => isKey(row?.key) && !row.key.startsWith("preg:")).slice(0, 60);
  if (wanted.length === 0) return;
  const touched = new Map(wanted.map((row) => [row.key, row.touched === true]));
  const found = await buscarFilas(userId, [...touched.keys()]);
  await anotarVistas(userId, found.map((fila) => ({ key: fila.key, label: fila.title, touched: touched.get(fila.key)! })), mexicoDay());
};

/** First day: the films they liked, marked as seen and liked, and the rows made from them. */
export const empezarCon = async (keys: string[]): Promise<ParaTiResult> => {
  const userId = await requireUserId();
  const wanted = [...new Set((Array.isArray(keys) ? keys : []).filter((key) => parseTitleKey(key)))].slice(0, 60);
  if (wanted.length < EMPEZAR_MIN) return { ok: false, error: `Elige al menos ${EMPEZAR_MIN}.` };
  const done: string[] = [];
  await runPool(wanted, 4, async (key) => {
    const result = await seenFromParaTi(key);
    if (result.ok) done.push(result.titleId);
  });
  if (done.length === 0) return { ok: false, error: "No pudimos guardarlas. Intenta de nuevo." };
  await db.update(titles).set({ impliedRating: VISTE_RATING.liked }).where(and(eq(titles.userId, userId), inArray(titles.id, done), isNull(titles.rating)));
  const sets = await loadSets(userId);
  await rehacerFilas(userId, filtroDe(sets.prefs, sets.platforms));
  return { ok: true };
};

/** «Tu gusto»: one thing they told Para ti, or all of them, forgotten. */
export const olvidarSenal = async (key: string): Promise<ParaTiResult> => {
  const userId = await requireUserId();
  if (!isKey(key)) return { ok: false, error: "No entendimos ese cambio." };
  await borrarSenal(userId, key);
  return { ok: true };
};

export const olvidarSenales = async (): Promise<ParaTiResult> => {
  await borrarSenales(await requireUserId());
  return { ok: true };
};
