import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { catalog, db, titles } from "@/db";
import type { ConocidosFilm } from "@/lib/people/conocidos";

/**
 * The watched films of the person that share someone with `personIds`, for «Ya los conocías». The
 * database looks inside the stored people (FIL-126): a ficha matches a few films, not the whole library.
 */
export const loadConocidosFilms = async (userId: string, personIds: readonly number[]): Promise<ConocidosFilm[]> => {
  if (personIds.length === 0) {
    return [];
  }
  // `watchedAt` inside the CASE keeps this check after the join: on its own the planner may run it over the whole catalog.
  const people = sql`case when ${titles.watchedAt} is not null and jsonb_typeof(${catalog.tmdbPeople}) = 'array' then ${catalog.tmdbPeople} else '[]'::jsonb end`;
  return db
    .select({
      catalogId: catalog.id,
      tmdbId: catalog.tmdbId,
      name: catalog.name,
      rating: titles.rating,
      posterPath: catalog.posterPath,
      people: catalog.tmdbPeople,
    })
    .from(titles)
    .innerJoin(catalog, eq(titles.catalogId, catalog.id))
    .where(
      and(
        eq(titles.userId, userId),
        isNotNull(titles.watchedAt),
        eq(catalog.kind, "MOVIE"),
        sql`exists (select 1 from jsonb_array_elements(${people}) as person where ${inArray(sql`person->>'id'`, [...new Set(personIds)].map(String))})`,
      ),
    );
};
