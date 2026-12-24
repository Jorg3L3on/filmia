import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { catalog, db, titles } from "@/db";
import type { CineFilm } from "@/lib/cine";
import { CAST_DEPTH, cineCastOf, faceOrDirector, knownFace, type CineFace, type PersonHistory } from "@/lib/cine-people";

/** A film as /cine draws it (FIL-100): what the rails have, plus genre, cast and one face. */
export type CineCard = CineFilm & {
  genres: string[];
  castNames: string[];
  /** Someone you follow in it: a face with your history, or none. */
  known: CineFace | null;
  /** `known`, or else its director. */
  face: CineFace | null;
};

const genreNamesOf = (tmdbGenres: unknown): string[] =>
  Array.isArray(tmdbGenres)
    ? tmdbGenres.flatMap((genre: unknown) => {
        const name = typeof genre === "object" && genre !== null && "name" in genre ? genre.name : null;
        return typeof name === "string" && name.trim() ? [name.trim()] : [];
      })
    : [];

/**
 * Films seen and mean of your own stars for these people, as director or in the cast. Counted in
 * the database: a long diary would otherwise ship every seen film's cast on each visit.
 */
const getPeopleHistory = async (userId: string, personIds: readonly number[]): Promise<Map<number, PersonHistory>> => {
  if (personIds.length === 0) {
    return new Map();
  }
  const seen = db
    .select({
      titleId: titles.id,
      rating: titles.rating,
      personId: sql<string>`person.value ->> 'id'`.as("personId"),
    })
    .from(titles)
    .innerJoin(catalog, eq(catalog.id, titles.catalogId))
    .innerJoin(
      sql`lateral jsonb_array_elements(case when jsonb_typeof(${catalog.tmdbPeople}) = 'array' then ${catalog.tmdbPeople} else '[]'::jsonb end) as person(value)`,
      sql`person.value ->> 'role' in ('director', 'cast')`,
    )
    .where(
      and(
        eq(titles.userId, userId),
        eq(catalog.kind, "MOVIE"),
        isNotNull(titles.watchedAt),
        inArray(sql`person.value ->> 'id'`, personIds.map(String)),
      ),
    )
    // Someone who directs and acts in the same film saw it once.
    .groupBy(titles.id, titles.rating, sql`person.value ->> 'id'`)
    .as("seen");
  const rows = await db
    .select({
      personId: seen.personId,
      seen: sql<number>`count(*)::int`,
      avgRating: sql<number | null>`avg(${seen.rating})::float8`,
    })
    .from(seen)
    .groupBy(seen.personId);
  return new Map(rows.map((row) => [Number(row.personId), { seen: row.seen, avgRating: row.avgRating }]));
};

/** Dresses every film of the page at once: two reads, however many films there are. */
export const dressCineFilms = async (userId: string, films: readonly CineFilm[]): Promise<Map<string, CineCard>> => {
  const ids = [...new Set(films.map((film) => film.catalogId))];
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await db
    .select({ id: catalog.id, tmdbPeople: catalog.tmdbPeople, tmdbGenres: catalog.tmdbGenres })
    .from(catalog)
    .where(inArray(catalog.id, ids));
  const details = new Map(
    rows.map((row) => [row.id, { cast: cineCastOf(row.tmdbPeople, CAST_DEPTH), genres: genreNamesOf(row.tmdbGenres) }]),
  );
  const personIds = new Set(
    films.flatMap((film) => [...film.directors, ...(details.get(film.catalogId)?.cast ?? [])].map((person) => person.id)),
  );
  const histories = await getPeopleHistory(userId, [...personIds]);

  return new Map(
    films.map((film) => {
      const { cast = [], genres = [] } = details.get(film.catalogId) ?? {};
      const known = knownFace(film.directors, cast, histories);
      return [
        film.catalogId,
        {
          ...film,
          genres: genres.slice(0, 2),
          castNames: cast.slice(0, 3).map((person) => person.name),
          known,
          face: faceOrDirector(known, film.directors),
        },
      ];
    }),
  );
};
