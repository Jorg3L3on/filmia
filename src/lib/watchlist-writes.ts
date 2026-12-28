import { and, eq, gte, sql } from "drizzle-orm";
import { db, listItems, lists } from "@/db";
import { addTitleToListFor, removeFromListFor, restoreToListFor } from "@/lib/list-writes";
import { signListUndo, type RemovedListItem } from "@/lib/list-undo";
import { WATCHLIST_SLUG } from "@/lib/list-slugs";

/**
 * Taking a title off Quiero ver so that «Deshacer» can put it back (FIL-150): same signed undo as
 * the other lists, plus the room it needs when another film took its place meanwhile.
 */

const watchlistIdOf = async (userId: string) =>
  (
    await db.query.lists.findFirst({
      where: and(eq(lists.userId, userId), eq(lists.slug, WATCHLIST_SLUG)),
      columns: { id: true },
    })
  )?.id ?? null;

/** The update that opens a gap at `position`: that film and the ones after it move one down. */
export const makeRoomAt = (listId: string, position: number) =>
  db
    .update(listItems)
    .set({ position: sql`${listItems.position} + 1` })
    .where(and(eq(listItems.listId, listId), gte(listItems.position, position)));

/** `undo` is null when the title was not in Quiero ver. */
export const takeOffWatchlistFor = async (userId: string, titleId: string): Promise<{ undo: string | null }> => {
  const listId = await watchlistIdOf(userId);
  if (!listId) return { undo: null };
  const { row } = await removeFromListFor(userId, listId, titleId);
  if (!row) return { undo: null };
  const removed: RemovedListItem = {
    ...row,
    addedAt: row.addedAt.toISOString(),
    chosenAt: row.chosenAt?.toISOString() ?? null,
  };
  return { undo: signListUndo(removed, userId) };
};

/** `row` must come from `readListUndo`. */
export const putBackOnWatchlistFor = async (userId: string, row: RemovedListItem) => {
  const items = await db
    .select({ catalogId: listItems.catalogId, position: listItems.position })
    .from(listItems)
    .where(eq(listItems.listId, row.listId));
  const isBack = items.some((item) => item.catalogId === row.catalogId);
  if (!isBack && row.listId === (await watchlistIdOf(userId)) && items.some((item) => item.position === row.position)) {
    await makeRoomAt(row.listId, row.position);
  }
  await restoreToListFor(userId, row);
};

/**
 * «Mover a una lista»: first in the other list, then out of Quiero ver, so a cut in between leaves
 * the title in both and never in none. `added` is false when that list already had it.
 */
export const moveOffWatchlistFor = async (userId: string, titleId: string, listId: string) => {
  const { list, added } = await addTitleToListFor(userId, listId, titleId);
  const { undo } = await takeOffWatchlistFor(userId, titleId);
  return { undo, added, listName: list.name };
};
