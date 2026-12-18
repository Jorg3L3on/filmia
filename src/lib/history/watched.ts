import { and, desc, eq } from "drizzle-orm";
import { catalog, db, titles } from "@/db";
import { HISTORY_ROW_SIZE, type RecentWatch } from "@/lib/history/types";
import { datedWatch } from "@/lib/queries";

/**
 * «Lo último que viste» (FIL-I81-4): the person's newest Diario entries, newest watch first, with
 * the rating they gave. Only dated watches count (game answers are not Diario entries). Both kinds
 * come back; Buscar's Películas and Series chips narrow the row on the client.
 */
export const getRecentWatched = async (userId: string): Promise<RecentWatch[]> => {
  const rows = await db
    .select({
      titleId: titles.id,
      kind: catalog.kind,
      name: catalog.name,
      posterPath: catalog.posterPath,
      watchedAt: titles.watchedAt,
      rating: titles.rating,
    })
    .from(titles)
    .innerJoin(catalog, eq(titles.catalogId, catalog.id))
    .where(and(eq(titles.userId, userId), datedWatch()))
    .orderBy(desc(titles.watchedAt), desc(titles.updatedAt))
    .limit(HISTORY_ROW_SIZE);
  return rows.map((row) => ({ ...row, watchedAt: row.watchedAt!.toISOString() }));
};
