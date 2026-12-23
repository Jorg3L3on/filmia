import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { catalog, db, listItems, lists, titles } from "@/db";
import { TitleKind } from "@/db/enums";
import { WATCHLIST_SLUG } from "@/lib/lists";

/** Of these films (TMDB ids), the ones you watched and the ones in your Quiero ver. */
export const ownFilmsState = async (userId: string, tmdbIds: readonly number[]) => {
  const watched = new Set<number>();
  const queued = new Set<number>();
  if (tmdbIds.length === 0) {
    return { watched, queued };
  }
  const ids = [...new Set(tmdbIds)];
  const [seen, inList] = await Promise.all([
    db
      .select({ tmdbId: catalog.tmdbId })
      .from(titles)
      .innerJoin(catalog, eq(titles.catalogId, catalog.id))
      .where(
        and(eq(titles.userId, userId), eq(catalog.kind, TitleKind.MOVIE), isNotNull(titles.watchedAt), inArray(catalog.tmdbId, ids)),
      ),
    db
      .select({ tmdbId: catalog.tmdbId })
      .from(listItems)
      .innerJoin(lists, eq(listItems.listId, lists.id))
      .innerJoin(catalog, eq(listItems.catalogId, catalog.id))
      .where(
        and(eq(lists.userId, userId), eq(lists.slug, WATCHLIST_SLUG), eq(catalog.kind, TitleKind.MOVIE), inArray(catalog.tmdbId, ids)),
      ),
  ]);
  for (const row of seen) if (row.tmdbId) watched.add(row.tmdbId);
  for (const row of inList) if (row.tmdbId) queued.add(row.tmdbId);
  return { watched, queued };
};
