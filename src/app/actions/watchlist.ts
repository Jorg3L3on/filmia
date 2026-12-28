"use server";

import { and, asc, desc, eq } from "drizzle-orm";
import { QUEUE_NOTE_MAX, QUEUE_NOTE_TOO_LONG } from "@/lib/text-limits";
import { mxToday } from "@/lib/cine-core";
import { FUTURE_DATE_ERROR, isFutureDiaryDate } from "@/lib/diary-date";
import {
  parseOptionalDate,
  parseOptionalReview,
  parsePlatform,
  parseRating,
} from "@/lib/form-data";
import { ensureDefaultLists } from "@/lib/lists";
import { reorderListItems } from "@/lib/list-order";
import { parseQueuePlace, type QueuePlace } from "@/lib/queue-place";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { db, listItems, titles } from "@/db";
import { gone, GONE_COPY, type GoneResult } from "@/lib/action-gone";
import { catalogIdOfOwnTitle, catalogIdOfTitle } from "@/lib/list-items";
import {
  addToWatchlistFor,
  ensureWatchlistFor,
  markWatchedFor,
  restoreImpliedRatingFor,
  restoreWatchedFor,
  setImpliedRatingFor,
} from "@/lib/title-writes";
import { isDomainError } from "@/lib/domain-error";
import { readListUndo } from "@/lib/list-undo";
import { removeFromListFor } from "@/lib/list-writes";
import { requireUserId } from "@/lib/session";
import { scheduleTonightRecompute } from "@/lib/tonight-store";
import {
  makeRoomAt,
  moveOffWatchlistFor,
  putBackOnWatchlistFor,
  takeOffWatchlistFor,
} from "@/lib/watchlist-writes";

// Not exported: every export of a "use server" file is callable with any arguments.
const ensureWatchlist = ensureWatchlistFor;

export const ensureCurrentUserWatchlist = async () => {
  const userId = await requireUserId();
  return ensureWatchlist(userId);
};

export const ensureCurrentUserDefaultLists = async () => {
  const userId = await requireUserId();
  return ensureDefaultLists(userId);
};

export const addToWatchlist = async (titleId: string, queueNote?: string) => {
  const userId = await requireUserId();
  await addToWatchlistFor(userId, titleId, queueNote);
};

export const addToWatchlistById = async (titleId: string) => {
  await addToWatchlist(titleId);
};

export const addToWatchlistFromForm = async (formData: FormData) => {
  const titleId = String(formData.get("titleId") ?? "").trim();
  const queueNote = String(formData.get("queueNote") ?? "").trim();

  if (!titleId) {
    throw new Error("Elige un título para agregar.");
  }

  await addToWatchlist(titleId, queueNote || undefined);
};

/** `undo` puts the title back as it was: hand it to `restoreToWatchlist`. */
export const removeFromWatchlist = async (titleId: string): Promise<{ undo: string | null }> =>
  takeOffWatchlistFor(await requireUserId(), titleId);

type UndoAnswer = { ok: true } | { ok: false; error: string };

/** «Deshacer» of «Quitar de Quiero ver»: back in its place, with its note and date. */
export const restoreToWatchlist = async (undo: string): Promise<UndoAnswer> => {
  const userId = await requireUserId();
  const row = readListUndo(undo, userId);
  if (!row) {
    return { ok: false, error: "Ya no se puede deshacer. Agrégala de nuevo." };
  }
  try {
    await putBackOnWatchlistFor(userId, row);
    return { ok: true };
  } catch (caught) {
    if (isDomainError(caught)) return { ok: false, error: caught.message };
    throw caught;
  }
};

/** «Mover a una lista»: out of Quiero ver and into that list. `added` false: it was already there. */
export const moveToListFromWatchlist = async (
  titleId: string,
  listId: string,
): Promise<{ ok: true; undo: string | null; added: boolean; listName: string } | { ok: false; error: string }> => {
  const userId = await requireUserId();
  try {
    return { ok: true, ...(await moveOffWatchlistFor(userId, titleId, listId)) };
  } catch (caught) {
    if (isDomainError(caught)) return { ok: false, error: caught.message };
    throw caught;
  }
};

/** «Deshacer» of a move. `addedToListId`: the list that did not have it before, so it leaves it again. */
export const undoMoveFromWatchlist = async (
  undo: string,
  titleId: string,
  addedToListId: string | null,
): Promise<UndoAnswer> => {
  const back = await restoreToWatchlist(undo);
  if (back.ok && addedToListId) {
    await removeFromListFor(await requireUserId(), addedToListId, titleId);
  }
  return back;
};

export const removeFromWatchlistById = async (titleId: string) => {
  await removeFromWatchlist(titleId);
};

export const markWatchlistItemWatched = async (
  titleId: string,
  formData?: FormData,
) => {
  await markTitleWatched(titleId, formData);
};

export const markTitleWatched = async (
  titleId: string,
  formData?: FormData,
): Promise<QueuePlace | null> => {
  const userId = await requireUserId();
  // Missing field leaves the column. Present and empty ("") still clears.
  const rating = formData?.has("rating") ? parseRating(formData.get("rating")) : undefined;
  const review = formData?.has("review") ? parseOptionalReview(formData.get("review")) : undefined;
  // Only touch «Dónde la vi» when the field was sent; "" (Ninguna) → null.
  const platform = formData?.has("platform")
    ? parsePlatform(formData.get("platform"))
    : undefined;
  const watchedAt =
    parseOptionalDate(formData?.get("watchedAt") ?? null) ??
    parseOptionalDate(mxToday());

  if (!watchedAt) {
    throw new Error("La fecha vista no es válida.");
  }
  if (isFutureDiaryDate(watchedAt)) {
    throw new Error(FUTURE_DATE_ERROR);
  }

  return markWatchedFor(userId, titleId, { watchedAt, rating, review, platform });
};

/** Undo for «Vi esto»: clear the entry and put it back in Quiero ver, in the `place` it had (with its note) when known. */
export const undoMarkWatched = async (titleId: string, place?: QueuePlace | null) => {
  const userId = await requireUserId();
  const watchlist = await ensureWatchlist(userId);
  const updated = await db
    .update(titles)
    .set({ watchedAt: null, watchedUndated: false })
    .where(and(eq(titles.id, titleId), eq(titles.userId, userId)))
    .returning({ id: titles.id });

  if (updated.length === 0) {
    throw new Error("Título no encontrado.");
  }

  const catalogId = await catalogIdOfOwnTitle(userId, titleId);
  if (!catalogId) {
    throw new Error("Título no encontrado.");
  }
  const back = parseQueuePlace(place);
  const items = await db
    .select({ catalogId: listItems.catalogId, position: listItems.position })
    .from(listItems)
    .where(eq(listItems.listId, watchlist.id))
    .orderBy(desc(listItems.position));
  // Already there: a second try, or it was added again meanwhile.
  if (!items.some((item) => item.catalogId === catalogId)) {
    const insert = db
      .insert(listItems)
      .values({
        listId: watchlist.id,
        catalogId,
        addedByUserId: userId,
        position: back?.position ?? (items[0]?.position ?? -1) + 1,
        queueNote: back?.queueNote ?? null,
      })
      .onConflictDoNothing();
    // Reordered meanwhile, another film may hold that place: make room for this one.
    if (back && items.some((item) => item.position === back.position)) {
      await db.batch([makeRoomAt(watchlist.id, back.position), insert]);
    } else {
      await insert;
    }
  }

  refreshAfterSave();
  scheduleTonightRecompute(userId);
};

export const clearTitleWatched = async (titleId: string) => {
  const userId = await requireUserId();

  const updated = await db
    .update(titles)
    .set({ watchedAt: null, watchedUndated: false })
    .where(and(eq(titles.id, titleId), eq(titles.userId, userId)))
    .returning({ id: titles.id });

  if (updated.length === 0) {
    throw new Error("Título no encontrado.");
  }

  refreshAfterSave();
  scheduleTonightRecompute(userId);
};

/**
 * Deshacer of «Quitar del diario». Restores the original calendar day at noon UTC.
 * Session and ownership are required: the update matches `userId` and only fills a
 * null `watchedAt`, so it never overwrites a newer date or another person's row.
 */
export const restoreTitleWatched = async (titleId: string, isoDate: string, undated = false) => {
  const userId = await requireUserId();
  return restoreWatchedFor(userId, titleId, isoDate, undated === true);
};

export const updateWatchlistNote = async (titleId: string, formData: FormData): Promise<GoneResult | undefined> => {
  const userId = await requireUserId();
  const watchlist = await ensureWatchlist(userId);
  const queueNote = String(formData.get("queueNote") ?? "").trim() || null;
  if (queueNote && queueNote.length > QUEUE_NOTE_MAX) {
    throw new Error(QUEUE_NOTE_TOO_LONG);
  }

  const changed = await db
    .update(listItems)
    .set({ queueNote })
    .where(and(eq(listItems.listId, watchlist.id), eq(listItems.catalogId, catalogIdOfTitle(titleId))))
    .returning({ catalogId: listItems.catalogId });
  // FIL-39 · the title left Quiero ver meanwhile (another tab, marked watched): say so.
  if (changed.length === 0) return gone(GONE_COPY.watchlistItem);

  refreshAfterSave();
  scheduleTonightRecompute(userId);
};

/** «Subir al principio» from the ficha menu: the title becomes #1, everything else keeps its order. */
export const moveWatchlistItemToTop = async (titleId: string) => {
  const userId = await requireUserId();
  const watchlist = await ensureWatchlist(userId);
  const catalogId = await catalogIdOfOwnTitle(userId, titleId);
  const items = await db.query.listItems.findMany({
    where: eq(listItems.listId, watchlist.id),
    orderBy: [asc(listItems.position)],
    columns: { catalogId: true },
  });
  if (!catalogId || !items.some((item) => item.catalogId === catalogId)) {
    throw new Error("Ese título no está en Quiero ver.");
  }
  await reorderListItems(watchlist.id, [
    catalogId,
    ...items.map((item) => item.catalogId).filter((id) => id !== catalogId),
  ]);
  refreshAfterSave();
  scheduleTonightRecompute(userId);
};

/** FIL-28: the toast's «Me gustó» / «No tanto». Never touches stars the person already gave. */
export const quickRateWatched = async (titleId: string, answer: unknown) => {
  if (answer !== "liked" && answer !== "meh") {
    throw new Error("Respuesta no válida.");
  }
  const userId = await requireUserId();
  return setImpliedRatingFor(userId, titleId, answer);
};

/** Deshacer after a quick answer: the implied rating goes back to what it was. */
export const undoQuickRate = async (titleId: string, previous: unknown) => {
  const value = previous === null ? null : Number(previous);
  if (value !== null && !(Number.isInteger(value) && value >= 1 && value <= 10)) {
    throw new Error("Calificación no válida.");
  }
  const userId = await requireUserId();
  await restoreImpliedRatingFor(userId, titleId, value);
};
