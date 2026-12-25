import { and, asc, desc, eq, gte } from "drizzle-orm";
import { catalog, db, titles } from "@/db";
import { toDateInput } from "@/lib/dates";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import type { FilmEntry } from "@/lib/year-in-film";

/** The diary since `since` as «Tu año en cine» and «Tu mes en cine» read it: `loadWatchedBetween` with only their columns. */
export const loadFilmEntries = async (userId: string, since: Date): Promise<FilmEntry[]> => {
  const rows = await db
    .select({
      id: titles.id,
      name: catalog.name,
      posterPath: catalog.posterPath,
      watchedAt: titles.watchedAt,
      runtimeMinutes: catalog.runtimeMinutes,
      kind: catalog.kind,
      rating: titles.rating,
      tmdbGenres: catalog.tmdbGenres,
    })
    .from(titles)
    .innerJoin(catalog, eq(titles.catalogId, catalog.id))
    .where(and(eq(titles.userId, userId), eq(titles.watchedUndated, false), gte(titles.watchedAt, since)))
    .orderBy(desc(titles.watchedAt), asc(titles.createdAt));
  return rows.map(({ tmdbGenres, ...row }) => ({
    ...row,
    watchedAt: row.watchedAt ? toDateInput(row.watchedAt) + "T12:00:00Z" : null,
    genres: parseStoredTmdbGenres(tmdbGenres).map((genre) => genre.name),
  }));
};
