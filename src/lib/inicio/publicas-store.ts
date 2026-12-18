import { and, count, eq, inArray, isNotNull } from "drizzle-orm";
import { db, filmiaListItems, titles } from "@/db";
import { getPublishedFilmiaLists } from "@/lib/filmia-lists/store";
import { publicasOf, type Publicas } from "@/lib/inicio/publicas";

/** The published Filmia lists as Inicio's covers, with how many titles of each the person has seen. */
export const loadPublicas = async (userId: string): Promise<Publicas | null> => {
  const lists = await getPublishedFilmiaLists();
  if (lists.length === 0) return null;
  const seen = await db
    .select({ listId: filmiaListItems.listId, n: count() })
    .from(filmiaListItems)
    .innerJoin(titles, and(eq(titles.catalogId, filmiaListItems.catalogId), eq(titles.userId, userId), isNotNull(titles.watchedAt)))
    .where(and(inArray(filmiaListItems.listId, lists.map((list) => list.id)), eq(filmiaListItems.pending, false)))
    .groupBy(filmiaListItems.listId);
  return publicasOf(lists, new Map(seen.map((row) => [row.listId, row.n])));
};
