/**
 * FIL-I82-3 · following a Filmia list. A followed list goes first in the «De Filmia» shelf and
 * shows «Nuevos títulos» when titles were added after the person last opened it (`seenAt`).
 * «Ver todas» filters the lists by where they come from.
 */
import { and, count, eq, gt, inArray } from "drizzle-orm";
import { db, filmiaListFollows, filmiaListItems } from "@/db";
import type { FilmiaListSource } from "@/lib/filmia-lists/core";

export type FilmiaFollow = { followedAt: Date; newCount: number };

/** «Ver todas» filter: every list, «Lo dijo alguien» or «Selección de Filmia». */
export type FilmiaListFilter = "todas" | "dijo" | "seleccion";

export const FILMIA_LIST_FILTERS: ReadonlyArray<{ value: FilmiaListFilter; label: string }> = [
  { value: "todas", label: "Todas" },
  { value: "dijo", label: "Lo dijo alguien" },
  { value: "seleccion", label: "Selección de Filmia" },
];

/** The filter from `?fuente=`; anything unknown is «todas». */
export const parseFilmiaListFilter = (value: unknown): FilmiaListFilter =>
  value === "dijo" || value === "seleccion" ? value : "todas";

export const filterFilmiaLists = <T extends { source: FilmiaListSource }>(lists: readonly T[], filter: FilmiaListFilter): T[] =>
  filter === "todas" ? [...lists] : lists.filter((list) => (filter === "dijo" ? list.source === "DIJO" : list.source === "SELECCION"));

/**
 * Followed lists first (the most recently followed on top), then the rest in their own order.
 * The sort is stable, so the unfollowed keep the shelf's order.
 */
export const orderFollowedFirst = <T extends { id: string }>(lists: readonly T[], follows: ReadonlyMap<string, FilmiaFollow>): T[] =>
  lists
    .map((list, index) => ({ list, index, follow: follows.get(list.id) }))
    .sort((a, b) => {
      if (a.follow && b.follow) return b.follow.followedAt.getTime() - a.follow.followedAt.getTime() || a.index - b.index;
      if (a.follow) return -1;
      if (b.follow) return 1;
      return a.index - b.index;
    })
    .map(({ list }) => list);

/** «1 título nuevo» / «3 títulos nuevos». */
export const newTitlesLabel = (n: number) => (n === 1 ? "1 título nuevo" : `${n} títulos nuevos`);

export const followFilmiaList = async (userId: string, listId: string) => {
  await db.insert(filmiaListFollows).values({ userId, listId }).onConflictDoNothing();
};

export const unfollowFilmiaList = async (userId: string, listId: string) => {
  await db.delete(filmiaListFollows).where(and(eq(filmiaListFollows.userId, userId), eq(filmiaListFollows.listId, listId)));
};

export const isFollowingFilmiaList = async (userId: string, listId: string) => {
  const row = await db.query.filmiaListFollows.findFirst({
    where: and(eq(filmiaListFollows.userId, userId), eq(filmiaListFollows.listId, listId)),
    columns: { listId: true },
  });
  return Boolean(row);
};

/** The person opened the list: what was new is now seen. */
export const markFilmiaListSeen = async (userId: string, listId: string) => {
  await db
    .update(filmiaListFollows)
    .set({ seenAt: new Date() })
    .where(and(eq(filmiaListFollows.userId, userId), eq(filmiaListFollows.listId, listId)));
};

/**
 * Every list the person follows, with how many published titles were added after they last opened
 * it. Lists not in `listIds` are left out when it is given.
 */
export const getFilmiaFollows = async (userId: string, listIds?: readonly string[]): Promise<Map<string, FilmiaFollow>> => {
  if (listIds && listIds.length === 0) return new Map();
  const where = listIds
    ? and(eq(filmiaListFollows.userId, userId), inArray(filmiaListFollows.listId, [...listIds]))
    : eq(filmiaListFollows.userId, userId);
  const [follows, fresh] = await Promise.all([
    db.select({ listId: filmiaListFollows.listId, followedAt: filmiaListFollows.followedAt }).from(filmiaListFollows).where(where),
    db
      .select({ listId: filmiaListFollows.listId, n: count() })
      .from(filmiaListFollows)
      .innerJoin(
        filmiaListItems,
        and(
          eq(filmiaListItems.listId, filmiaListFollows.listId),
          eq(filmiaListItems.pending, false),
          gt(filmiaListItems.addedAt, filmiaListFollows.seenAt),
        ),
      )
      .where(where)
      .groupBy(filmiaListFollows.listId),
  ]);
  const freshBy = new Map(fresh.map((row) => [row.listId, Number(row.n)]));
  return new Map(follows.map((row) => [row.listId, { followedAt: row.followedAt, newCount: freshBy.get(row.listId) ?? 0 }]));
};
