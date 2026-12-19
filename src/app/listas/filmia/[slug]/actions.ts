"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { catalog, db, titles } from "@/db";
import { filmiaListHref } from "@/lib/filmia-lists/core";
import { getUserStateFor } from "@/lib/filmia-lists/read";
import { getFilmiaListBySlug } from "@/lib/filmia-lists/store";
import { requireUserId } from "@/lib/session";
import { revalidateWatchlistSurfaces } from "@/lib/revalidate-surfaces";
import { addToWatchlistFor, ensureOwnTitleFor, removeFromWatchlistFor } from "@/lib/title-writes";
import { scheduleTonightRecompute } from "@/lib/tonight-store";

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

export type FilmiaToggleResult = { ok: true } | { ok: false; error: string };

/** One catalog row of that published list, and the person's own title for it (made when missing). */
const ownTitleInList = async (userId: string, slug: unknown, catalogId: unknown) => {
  if (typeof slug !== "string" || !slug || typeof catalogId !== "string") return null;
  const list = await getFilmiaListBySlug(slug);
  if (!list || !list.items.some((item) => item.catalogId === catalogId)) return null;
  const row = await db.query.catalog.findFirst({ where: eq(catalog.id, catalogId) });
  if (!row) return null;
  const { titleId } = await ensureOwnTitleFor(userId, row);
  return { list, titleId };
};

const done = (userId: string, slug: string, titleId: string) => {
  revalidateWatchlistSurfaces(titleId);
  revalidatePath(filmiaListHref(slug));
  revalidatePath("/listas");
  scheduleTonightRecompute(userId);
};

/**
 * FIL-I87-2 · «Quiero verla» tapped again in the Fichas view: takes that title of the list back out
 * of Quiero ver. Adding it is `addFilmiaListToWatchlist` with its catalog id.
 */
export const removeFilmiaTitleFromWatchlist = async (slug: unknown, catalogId: unknown): Promise<FilmiaToggleResult> => {
  const userId = await requireUserId();
  const found = await ownTitleInList(userId, slug, catalogId);
  if (!found) return { ok: false, error: "Ese título no está en la lista." };
  await removeFromWatchlistFor(userId, found.titleId);
  done(userId, found.list.slug, found.titleId);
  return { ok: true };
};

/**
 * FIL-I87-2 · «Ya la vi» in the Fichas view: watched without a date (the diary skips it), like Para
 * ti. Tapped again it undoes only that: a title with a date or a rating is left alone.
 */
export const setFilmiaTitleSeen = async (slug: unknown, catalogId: unknown, seen: unknown): Promise<FilmiaToggleResult> => {
  const userId = await requireUserId();
  if (typeof seen !== "boolean") return { ok: false, error: "No pudimos guardarlo." };
  const found = await ownTitleInList(userId, slug, catalogId);
  if (!found) return { ok: false, error: "Ese título no está en la lista." };
  const mine = and(eq(titles.id, found.titleId), eq(titles.userId, userId));
  if (seen) {
    await db.update(titles).set({ watchedAt: new Date(), watchedUndated: true }).where(and(mine, isNull(titles.watchedAt)));
  } else {
    const cleared = await db
      .update(titles)
      .set({ watchedAt: null, watchedUndated: false })
      .where(and(mine, eq(titles.watchedUndated, true), isNull(titles.rating)))
      .returning({ id: titles.id });
    // Seen on a date or rated: that belongs to the diary, not to a tap here.
    if (cleared.length === 0) {
      return { ok: false, error: "Está en tu diario con fecha o calificación: cámbiala desde su ficha." };
    }
  }
  done(userId, found.list.slug, found.titleId);
  return { ok: true };
};
