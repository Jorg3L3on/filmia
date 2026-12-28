"use server";

import { and, desc, eq, inArray } from "drizzle-orm";
import { publicErrorMessage } from "@/lib/public-error";
import { redirect, RedirectType } from "next/navigation";
import { db, listItems, lists } from "@/db";
import {
  upsertTitleFromTmdbForUser,
  type AddTitleFromTmdbInput,
} from "@/lib/add-title-from-tmdb";
import { canOnList } from "@/lib/list-access-core";
import { LIST_NOT_FOUND, listAccessFor, requireListAccess } from "@/lib/list-access";
import { catalogIdOfOwnTitle } from "@/lib/list-items";
import { type ListFormState } from "@/lib/list-names";
import {
  isFixedListSlug,
  isSeriesStatusListSlug,
  listHref,
} from "@/lib/lists";
import {
  type ListMoveDirection,
  reorderListItems,
  swapAdjacentListItems,
  swapListItemPositions,
} from "@/lib/list-order";
import { readListUndo, signListUndo } from "@/lib/list-undo";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { requireUserId } from "@/lib/session";
import { scheduleTonightRecompute } from "@/lib/tonight-store";
import { isDomainError } from "@/lib/domain-error";
import {
  addTitleToListFor,
  createListFor,
  listAccessOrThrow,
  parseListDescription,
  parseListName,
  removeFromListFor,
  resolveListItemCatalogIds,
  restoreToListFor,
  userListNameError,
  YEAR_TOP_FROM_CINE,
} from "@/lib/list-writes";

/** Tu top 10 del año only takes films of that year you saw, through `saveYearTop`. */

type ListSaveOutcome = { error: string } | { redirectTo: string };

const readListFormValues = (formData: FormData) => ({
  name: String(formData.get("name") ?? ""),
  description: String(formData.get("description") ?? ""),
});

const saveNewList = async (formData: FormData): Promise<ListSaveOutcome> => {
  const userId = await requireUserId();
  try {
    const { listId } = await createListFor(userId, {
      name: String(formData.get("name") ?? ""),
      description: String(formData.get("description") ?? ""),
    });
    return { redirectTo: `/listas/${listId}` };
  } catch (error) {
    if (isDomainError(error)) return { error: error.message };
    throw error;
  }
};

const saveListChanges = async (
  listId: string,
  formData: FormData,
): Promise<ListSaveOutcome> => {
  const { userId, list: existing } = await requireListAccess(listId, "manage");
  const describedAs = parseListDescription(formData.get("description"));
  if ("error" in describedAs) {
    return describedAs;
  }
  const { description } = describedAs;
  const fixed = isFixedListSlug(existing.slug);

  let name = existing.name;
  if (!fixed) {
    const parsed = parseListName(formData.get("name"));
    if ("error" in parsed) {
      return parsed;
    }

    name = parsed.name;
    const nameError = await userListNameError(userId, name, existing);
    if (nameError) {
      return { error: nameError };
    }
  }

  await db.update(lists).set({ name, description }).where(eq(lists.id, listId));

  refreshAfterSave();
  return { redirectTo: listHref(existing) };
};

/** Crea una lista propia (`useActionState`): los errores de nombre vuelven al formulario. */
export const createListWithFeedback = async (
  _prev: ListFormState,
  formData: FormData,
): Promise<ListFormState> => {
  const outcome = await saveNewList(formData);
  if ("error" in outcome) {
    return { error: outcome.error, values: readListFormValues(formData) };
  }

  // Replaces the form: «atrás» goes to where the person was before it, not to the used form.
  redirect(outcome.redirectTo, RedirectType.replace);
};

/** Edita una lista (`useActionState`): los errores de nombre vuelven al formulario. */
export const updateListWithFeedback = async (
  listId: string,
  _prev: ListFormState,
  formData: FormData,
): Promise<ListFormState> => {
  const outcome = await saveListChanges(listId, formData);
  if ("error" in outcome) {
    return { error: outcome.error, values: readListFormValues(formData) };
  }

  // Replaces the form: «atrás» goes to where the person was before it, not to the used form.
  redirect(outcome.redirectTo, RedirectType.replace);
};

export const deleteList = async (listId: string) => {
  const { list: existing } = await requireListAccess(listId, "manage");

  if (isFixedListSlug(existing.slug)) {
    throw new Error("Las listas diarias no se pueden borrar.");
  }

  await db.delete(lists).where(eq(lists.id, listId));
  refreshAfterSave();
};

export const addTitleToList = async (listId: string, titleId: string) => {
  if (!titleId) {
    throw new Error("Elige un título para agregar.");
  }
  await addTitleToListFor(await requireUserId(), listId, titleId);
};

/** `titleId`: your own title, or the catalog id of a film someone else added. */
export const removeTitleFromList = async (listId: string, titleId: string): Promise<{ undo: string | null }> => {
  const { row } = await removeFromListFor(await requireUserId(), listId, titleId);
  if (!row) {
    return { undo: null };
  }
  const removed = { ...row, addedAt: row.addedAt.toISOString(), chosenAt: row.chosenAt?.toISOString() ?? null };
  return { undo: signListUndo(removed, await requireUserId()) };
};

/** «Deshacer»: `undo` is what `removeTitleFromList` answered. The title returns to its place. */
export const restoreTitleToList = async (undo: string): Promise<{ ok: true } | { ok: false; error: string }> => {
  const userId = await requireUserId();
  const row = readListUndo(undo, userId);
  if (!row) {
    return { ok: false, error: "Ya no se puede deshacer. Agrégala de nuevo." };
  }
  try {
    await restoreToListFor(userId, row);
    return { ok: true };
  } catch (caught) {
    if (isDomainError(caught)) return { ok: false, error: caught.message };
    throw caught;
  }
};

/**
 * «Mover a otra lista»: into `toListId` and out of `fromListId`, in that order, so a failure never
 * loses the title. `added` false: it was already there.
 */
export const moveTitleToList = async (
  fromListId: string,
  titleId: string,
  toListId: string,
): Promise<{ ok: true; undo: string | null; added: boolean; listName: string } | { ok: false; error: string }> => {
  const userId = await requireUserId();
  try {
    await listAccessOrThrow(userId, fromListId, "edit_items");
    const { list, added } = await addTitleToListFor(userId, toListId, titleId);
    const { undo } = await removeTitleFromList(fromListId, titleId);
    return { ok: true, undo, added, listName: list.name };
  } catch (caught) {
    if (isDomainError(caught)) return { ok: false, error: caught.message };
    throw caught;
  }
};

/** «Deshacer» of a move. `addedToListId`: the list that did not have it before, so it leaves it again. */
export const undoMoveToList = async (undo: string, titleId: string, addedToListId: string | null) => {
  const back = await restoreTitleToList(undo);
  if (back.ok && addedToListId) {
    await removeFromListFor(await requireUserId(), addedToListId, titleId);
  }
  return back;
};

export const toggleTitleInList = async (listId: string, titleId: string) => {
  const { userId, list } = await requireListAccess(listId, "edit_items");

  if (isSeriesStatusListSlug(list.slug)) {
    throw new Error("Esta lista se actualiza sola con el estado de la serie.");
  }

  const catalogId = await catalogIdOfOwnTitle(userId, titleId);
  if (!catalogId) {
    throw new Error("Título no encontrado.");
  }

  const existing = await db.query.listItems.findFirst({
    where: and(eq(listItems.listId, listId), eq(listItems.catalogId, catalogId)),
  });

  if (existing) {
    await db
      .delete(listItems)
      .where(and(eq(listItems.listId, listId), eq(listItems.catalogId, catalogId)));
  } else {
    if (list.kind === "YEAR_TOP") {
      throw new Error(YEAR_TOP_FROM_CINE);
    }
    const last = await db.query.listItems.findFirst({
      where: eq(listItems.listId, listId),
      orderBy: [desc(listItems.position)],
    });

    // FIL-38 · a second tap racing the first finds the row already there: the title ends on the
    // list either way, never a 500.
    await db
      .insert(listItems)
      .values({
        listId,
        catalogId,
        addedByUserId: userId,
        position: (last?.position ?? -1) + 1,
      })
      .onConflictDoNothing();
  }

  refreshAfterSave();
  scheduleTonightRecompute(userId);
};

export const moveListItem = async (
  listId: string,
  titleId: string,
  direction: ListMoveDirection,
  neighborTitleId?: string | null,
) => {
  const { userId } = await requireListAccess(listId, "edit_items");
  const catalogIds = await resolveListItemCatalogIds(
    userId,
    listId,
    neighborTitleId ? [titleId, neighborTitleId] : [titleId],
  );
  const catalogId = catalogIds.get(titleId);
  const neighborCatalogId = neighborTitleId ? catalogIds.get(neighborTitleId) : undefined;
  if (!catalogId) {
    return;
  }
  if (neighborCatalogId) {
    await swapListItemPositions(listId, catalogId, neighborCatalogId);
  } else {
    await swapAdjacentListItems(listId, catalogId, direction);
  }
  refreshAfterSave();
};

export const reorderList = async (listId: string, orderedTitleIds: string[]) => {
  const { userId } = await requireListAccess(listId, "edit_items");
  const catalogIds = await resolveListItemCatalogIds(userId, listId, orderedTitleIds);
  const changed = await reorderListItems(
    listId,
    orderedTitleIds.flatMap((titleId) => catalogIds.get(titleId) ?? []),
  );
  if (changed) {
    refreshAfterSave();
  }
};

export type SaveTmdbTitleInListsResult =
  | { ok: true; titleId: string; created: boolean }
  | { ok: false; error: string };

/**
 * Upserts a TMDB title for the user (no Quiero ver / Visto side effects) and
 * applies a list diff in one round trip. Idempotent: re-adding is a no-op
 * (`onConflictDoNothing`), removing a missing row does nothing.
 */
export const saveTmdbTitleInLists = async ({
  tmdb,
  add,
  remove = [],
}: {
  tmdb: AddTitleFromTmdbInput;
  add: string[];
  remove?: string[];
}): Promise<SaveTmdbTitleInListsResult> => {
  const userId = await requireUserId();
  const addIds = [...new Set(add)];
  const removeIds = [...new Set(remove)].filter((id) => !addIds.includes(id));
  const touchedIds = [...addIds, ...removeIds];

  try {
    // Your lists and the shared ones where you are an editor.
    const accesses = await Promise.all(touchedIds.map((id) => listAccessFor(id, userId)));
    if (accesses.some((access) => !access || !canOnList(access.role, "edit_items"))) {
      return { ok: false, error: LIST_NOT_FOUND };
    }
    const owned = accesses.flatMap((access) => (access ? [access.list] : []));

    if (owned.some((list) => list.kind === "YEAR_TOP" && addIds.includes(list.id))) {
      return { ok: false, error: YEAR_TOP_FROM_CINE };
    }

    if (owned.some((list) => isSeriesStatusListSlug(list.slug))) {
      return { ok: false, error: "Esta lista se actualiza sola con el estado de la serie." };
    }

    const upserted = await upsertTitleFromTmdbForUser(userId, {
      tmdbId: tmdb.tmdbId,
      kind: tmdb.kind,
      name: tmdb.name,
      originalName: tmdb.originalName,
      year: tmdb.year,
      posterPath: tmdb.posterPath,
    });

    if (!upserted.ok) {
      return upserted;
    }

    const { titleId } = upserted;
    const catalogId = await catalogIdOfOwnTitle(userId, titleId);
    if (!catalogId) {
      return { ok: false, error: "Título no encontrado." };
    }

    if (addIds.length > 0) {
      const tails = await Promise.all(
        addIds.map((listId) =>
          db.query.listItems.findFirst({
            where: eq(listItems.listId, listId),
            orderBy: [desc(listItems.position)],
            columns: { position: true },
          }),
        ),
      );

      await db
        .insert(listItems)
        .values(
          addIds.map((listId, index) => ({
            listId,
            catalogId,
            addedByUserId: userId,
            position: (tails[index]?.position ?? -1) + 1,
          })),
        )
        .onConflictDoNothing();
    }

    if (removeIds.length > 0) {
      await db
        .delete(listItems)
        .where(and(eq(listItems.catalogId, catalogId), inArray(listItems.listId, removeIds)));
    }

    refreshAfterSave();
    scheduleTonightRecompute(userId);

    return { ok: true, titleId, created: upserted.created };
  } catch (caught) {
    return {
      ok: false,
      error: publicErrorMessage(caught, "No se pudo guardar en la lista."),
    };
  }
};

/** «Agregar título» in a list: a TMDB hit becomes a Filmia title and lands on the list. */
export const addTitleFromTmdbToList = async (
  listId: string,
  tmdb: AddTitleFromTmdbInput,
) => saveTmdbTitleInLists({ tmdb, add: [listId] });
