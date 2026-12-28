"use server";

import { and, desc, eq, isNull } from "drizzle-orm";
import { pinTonightFromSearch } from "@/app/actions/tonight";
import { db, listItems, lists, pickEvents, titles, users } from "@/db";
import { forgetUserAffinity } from "@/lib/affinity-store";
import { findCatalogByTmdb } from "@/lib/catalog";
import { WATCHLIST_SLUG } from "@/lib/list-slugs";
import { parseTitleKey, type PideTitle } from "@/lib/pide/engine";
import { isPedidoId } from "@/lib/pide/pedidos";
import { deleteAllPedidos, deletePedido, loadPedido } from "@/lib/pide/pedidos-store";
import { parseParaTiPrefs, type ParaTiPrefs } from "@/lib/pide/prefs";
import { loadPideSets, refreshPideTitles } from "@/lib/pide/store";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { requireUserId } from "@/lib/session";
import { ensureOwnTitleFor, removeFromWatchlistFor } from "@/lib/title-writes";
import { deleteLatestPickEvent, recordPickEvents, scheduleTonightRecompute } from "@/lib/tonight-store";

/**
 * Para ti's decision buttons (FIL-I65-5, kept for FIL-I66 when the session engine left in
 * FIL-I66-5): they write the person's choices. Titles arrive as `M603` / `S1396` keys.
 */

export type ParaTiResult = { ok: true } | { ok: false; error: string };

const NOT_FOUND = "No encontramos ese título.";
const LENS = "para-ti";

const refresh = (userId: string) => {
  forgetUserAffinity(userId);
  scheduleTonightRecompute(userId);
  refreshAfterSave();
};

const catalogOf = async (key: unknown) => {
  const title = parseTitleKey(key);
  if (!title) return null;
  const row = await findCatalogByTmdb(title.tmdbId, title.kind);
  return row ? { ...title, catalogId: row.id, row } : null;
};

/** «No me interesa»: never shown again (Hoy reads it too). */
export const dismissFromParaTi = async (key: string): Promise<ParaTiResult> => {
  const userId = await requireUserId();
  const found = await catalogOf(key);
  if (!found) return { ok: false, error: NOT_FOUND };
  await recordPickEvents(userId, [{ catalogId: found.catalogId, kind: "less_like", lens: LENS }]);
  refresh(userId);
  return { ok: true };
};

export const undoDismissFromParaTi = async (key: string): Promise<ParaTiResult> => {
  const userId = await requireUserId();
  const found = await catalogOf(key);
  if (!found) return { ok: false, error: NOT_FOUND };
  if (!(await deleteLatestPickEvent(userId, "less_like", { catalogId: found.catalogId }))) return { ok: false, error: "Ya no estaba descartado." };
  refresh(userId);
  return { ok: true };
};

/**
 * «Deshacer» on «Guardar» (FIL-I60-6): out of Quiero ver again. When the save had just created the
 * person's Title (and nothing was added to it since: unwatched, unrated), the Title goes too; a
 * Title they already had only leaves Quiero ver.
 */
export const undoSaveFromParaTi = async (titleId: string, created: boolean): Promise<ParaTiResult> => {
  const userId = await requireUserId();
  if (typeof titleId !== "string" || !/^[a-z0-9_-]{4,64}$/i.test(titleId)) return { ok: false, error: NOT_FOUND };
  const owned = await db.query.titles.findFirst({ where: and(eq(titles.id, titleId), eq(titles.userId, userId)), columns: { id: true } });
  if (!owned) return { ok: false, error: NOT_FOUND };
  await removeFromWatchlistFor(userId, titleId);
  if (created) {
    await db.delete(titles).where(and(eq(titles.id, titleId), eq(titles.userId, userId), isNull(titles.watchedAt), isNull(titles.rating)));
  }
  forgetUserAffinity(userId);
  refreshAfterSave();
  return { ok: true };
};

export type TonightFromParaTiResult = { ok: true; titleId: string; created: boolean; queued: boolean } | { ok: false; error: string };

/**
 * «Esta noche»: the same pin as from Buscar, plus what «Deshacer» needs to know. `queued` says this
 * pin is what put the title in Quiero ver; one that was already there stays there on undo.
 */
export const tonightFromParaTi = async (key: string): Promise<TonightFromParaTiResult> => {
  const userId = await requireUserId();
  const found = await catalogOf(key);
  if (!found) return { ok: false, error: NOT_FOUND };
  const [already] = await db
    .select({ id: listItems.catalogId })
    .from(listItems)
    .innerJoin(lists, eq(lists.id, listItems.listId))
    .where(and(eq(lists.userId, userId), eq(lists.slug, WATCHLIST_SLUG), eq(listItems.catalogId, found.catalogId)))
    .limit(1);
  const pinned = await pinTonightFromSearch({
    tmdbId: found.tmdbId,
    kind: found.kind,
    name: found.row.name,
    originalName: found.row.originalName,
    year: found.row.year,
    posterPath: found.row.posterPath,
  });
  return pinned.ok ? { ok: true, titleId: pinned.titleId, created: pinned.created, queued: !already } : pinned;
};

/** «Deshacer» of «Esta noche»: the pin goes, and Quiero ver ends as it was before it. */
export const undoTonightFromParaTi = async (titleId: string, created: boolean, queued: boolean): Promise<ParaTiResult> => {
  const userId = await requireUserId();
  if (typeof titleId !== "string" || !/^[a-z0-9_-]{4,64}$/i.test(titleId)) return { ok: false, error: NOT_FOUND };
  const [pin] = await db
    .select({ id: pickEvents.id })
    .from(pickEvents)
    .where(and(eq(pickEvents.userId, userId), eq(pickEvents.kind, "pinned"), eq(pickEvents.titleId, titleId)))
    .orderBy(desc(pickEvents.createdAt))
    .limit(1);
  if (!pin) return { ok: false, error: "Ya no estaba apartada." };
  await db.delete(pickEvents).where(and(eq(pickEvents.id, pin.id), eq(pickEvents.userId, userId)));
  if (queued) return undoSaveFromParaTi(titleId, created === true);
  refresh(userId);
  return { ok: true };
};

export type SeenResult = { ok: true; titleId: string; created: boolean } | { ok: false; error: string };

/** «Ya la vi»: into the library as watched, without a date (the diary skips it). */
export const seenFromParaTi = async (key: string): Promise<SeenResult> => {
  const userId = await requireUserId();
  const found = await catalogOf(key);
  if (!found) return { ok: false, error: NOT_FOUND };
  const { titleId, created } = await ensureOwnTitleFor(userId, {
    tmdbId: found.tmdbId,
    kind: found.kind,
    name: found.row.name,
    year: found.row.year,
    posterPath: found.row.posterPath,
  });
  await db
    .update(titles)
    .set({ watchedAt: new Date(), watchedUndated: true, updatedAt: new Date() })
    .where(and(eq(titles.id, titleId), eq(titles.userId, userId), isNull(titles.watchedAt)));
  refresh(userId);
  return { ok: true, titleId, created };
};

/** «Deshacer» of «Ya la vi»: puts back exactly what it wrote. */
export const undoSeenFromParaTi = async (titleId: string, created: boolean): Promise<ParaTiResult> => {
  const userId = await requireUserId();
  if (typeof titleId !== "string" || !/^[a-z0-9_-]{4,64}$/i.test(titleId)) return { ok: false, error: NOT_FOUND };
  const owned = and(eq(titles.id, titleId), eq(titles.userId, userId), eq(titles.watchedUndated, true), isNull(titles.rating));
  if (created) await db.delete(titles).where(and(owned, isNull(titles.impliedRating)));
  await db.update(titles).set({ watchedAt: null, watchedUndated: false, updatedAt: new Date() }).where(owned);
  refresh(userId);
  return { ok: true };
};

/** FIL-128 · «Mis plataformas», «Películas» and «Series» are remembered for the next visit. */
export const saveParaTiPrefs = async (prefs: ParaTiPrefs): Promise<ParaTiResult> => {
  const userId = await requireUserId();
  await db.update(users).set({ paraTiPrefs: parseParaTiPrefs(prefs) }).where(eq(users.id, userId));
  return { ok: true };
};

export type OpenPedidoResult = { ok: true; steps: string[]; titles: PideTitle[] } | { ok: false; error: string };

const NO_PEDIDO = "Ese pedido ya no está.";

/** FIL-128 · one of the person's own conversations, with its cards as they are today. */
export const openPedido = async (id: string): Promise<OpenPedidoResult> => {
  const userId = await requireUserId();
  if (!isPedidoId(id)) return { ok: false, error: NO_PEDIDO };
  const sets = await loadPideSets(userId);
  const pedido = await loadPedido(userId, id, sets);
  if (!pedido) return { ok: false, error: NO_PEDIDO };
  return { ok: true, steps: pedido.steps, titles: await refreshPideTitles(pedido.titles, sets.saved) };
};

/** FIL-128 · «Borrar» on one conversation of «Tus pedidos». Only the person's own. */
export const removePedido = async (id: string): Promise<ParaTiResult> => {
  const userId = await requireUserId();
  if (!isPedidoId(id) || !(await deletePedido(userId, id))) return { ok: false, error: NO_PEDIDO };
  refreshAfterSave();
  return { ok: true };
};

/** FIL-128 · «Borrar todo»: every stored conversation of this person. */
export const removeAllPedidos = async (): Promise<ParaTiResult> => {
  const userId = await requireUserId();
  await deleteAllPedidos(userId);
  refreshAfterSave();
  return { ok: true };
};

/** An answer was kept: «Tus pedidos» and the rows read it on the next visit instead of what the browser remembers. */
export const pedidoListo = async (): Promise<void> => {
  await requireUserId();
  refreshAfterSave();
};
