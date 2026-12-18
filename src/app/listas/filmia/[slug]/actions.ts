"use server";

import { inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { catalog, db } from "@/db";
import { filmiaListHref } from "@/lib/filmia-lists/core";
import { getUserStateFor } from "@/lib/filmia-lists/read";
import { getFilmiaListBySlug } from "@/lib/filmia-lists/store";
import { requireUserId } from "@/lib/session";
import { addToWatchlistFor, ensureOwnTitleFor } from "@/lib/title-writes";

export type FilmiaQueueResult = { ok: true; added: number } | { ok: false; error: string };

/**
 * FIL-I82-2 · «Agregar a Quiero ver» on one title of a Filmia list, or «Todas a Quiero ver» when
 * `catalogId` is left out. Only titles of that published list are taken; the ones the person
 * already saw or already has in Quiero ver are skipped.
 */
export const addFilmiaListToWatchlist = async (slug: unknown, catalogId?: unknown): Promise<FilmiaQueueResult> => {
  const userId = await requireUserId();
  if (typeof slug !== "string" || !slug) return { ok: false, error: "No encontramos esa lista." };
  const list = await getFilmiaListBySlug(slug);
  if (!list) return { ok: false, error: "No encontramos esa lista." };
  const inList = list.items.map((item) => item.catalogId);
  const wanted = catalogId === undefined ? inList : inList.filter((id) => id === catalogId);
  if (wanted.length === 0) return { ok: false, error: "Ese título no está en la lista." };

  const state = await getUserStateFor(userId, wanted);
  const todo = wanted.filter((id) => !state.seen.has(id) && !state.queued.has(id));
  if (todo.length === 0) return { ok: true, added: 0 };
  const rows = await db.select().from(catalog).where(inArray(catalog.id, todo));
  const byId = new Map(rows.map((row) => [row.id, row]));

  let added = 0;
  // In list order, so Quiero ver keeps the list's order.
  for (const id of todo) {
    const row = byId.get(id);
    if (!row) continue;
    const { titleId } = await ensureOwnTitleFor(userId, row);
    const result = await addToWatchlistFor(userId, titleId);
    if (result.added) added += 1;
  }
  revalidatePath(filmiaListHref(list.slug));
  revalidatePath("/listas");
  return { ok: true, added };
};
