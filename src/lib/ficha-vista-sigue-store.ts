import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { catalog, cinemaReleases, db, listItems, lists, titles } from "@/db";
import { TitleKind } from "@/db/enums";
import { directorNext, pickSimilar, type DirectorNext } from "@/lib/ficha-vista-sigue";
import { WATCHLIST_SLUG } from "@/lib/lists";
import type { Saga } from "@/lib/saga";
import { getSagaPartWhere, type SagaPartWhere } from "@/lib/saga/where";
import { getTmdbPersonFilmography, getTmdbRelated, isTmdbConfigured } from "@/lib/tmdb";
import type { TmdbPerson } from "@/lib/tmdb-people";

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

/** Your own Titles for these films: «Relacionadas» leaves out the ones the page already shows. */
export const ownTitleIds = async (userId: string, tmdbIds: Iterable<number>): Promise<Set<string>> => {
  const ids = [...new Set(tmdbIds)];
  if (ids.length === 0) {
    return new Set();
  }
  const rows = await db
    .select({ id: titles.id })
    .from(titles)
    .innerJoin(catalog, eq(titles.catalogId, catalog.id))
    .where(and(eq(titles.userId, userId), eq(catalog.kind, TitleKind.MOVIE), inArray(catalog.tmdbId, ids)));
  return new Set(rows.map((row) => row.id));
};

/** True while the film is on in Mexican theaters. */
export const filmInTheaters = async (tmdbId: number): Promise<boolean> => {
  const [row] = await db
    .select({ id: catalog.id })
    .from(cinemaReleases)
    .innerJoin(catalog, eq(cinemaReleases.catalogId, catalog.id))
    .where(and(eq(catalog.tmdbId, tmdbId), eq(catalog.kind, TitleKind.MOVIE), eq(cinemaReleases.status, "now")))
    .limit(1);
  return Boolean(row);
};

const NOTHING_OWN = { watched: new Set<number>(), queued: new Set<number>() };

export const sagaPartIds = (saga: Saga | null) => new Set(saga?.parts.map((part) => part.tmdbId) ?? []);

export type SiguePick = DirectorNext & { director: string; queued: boolean };

/** The film of «Lo que sigue»: the director's next, never a part of the saga (its section shows them). */
export const loadSigue = async ({
  tmdbId,
  sagaPromise,
  peoplePromise,
  userIdPromise,
}: {
  tmdbId: number | null;
  sagaPromise: Promise<Saga | null>;
  peoplePromise: Promise<TmdbPerson[]>;
  userIdPromise: Promise<string>;
}): Promise<SiguePick | null> => {
  const [userId, saga, people] = await Promise.all([
    userIdPromise,
    sagaPromise.catch(() => null),
    peoplePromise.catch(() => []),
  ]);
  const director = people.find((person) => person.role === "director");
  const filmography =
    director && isTmdbConfigured() ? await getTmdbPersonFilmography(director.id, "director").catch(() => null) : null;
  if (!director || !filmography) {
    return null;
  }
  const ids = [...filmography.upcoming, ...filmography.entries].map((entry) => entry.tmdbId);
  const own = await ownFilmsState(userId, ids).catch(() => NOTHING_OWN);
  const next = directorNext(filmography, tmdbId, own.watched, sagaPartIds(saga));
  return next ? { ...next, director: director.name, queued: own.queued.has(next.entry.tmdbId) } : null;
};

const CANDIDATES = 12;

/** The films of «Si te gustó» with where to see each; none that the saga or «Lo que sigue» already shows. */
export const loadGusto = async ({
  tmdbId,
  shownPromise,
  userIdPromise,
}: {
  tmdbId: number | null;
  shownPromise: Promise<ReadonlySet<number>>;
  userIdPromise: Promise<string>;
}) => {
  if (!tmdbId || !isTmdbConfigured()) {
    return [];
  }
  const related = await getTmdbRelated(tmdbId, "MOVIE", "recommendations").catch(() => []);
  const candidates = related.slice(0, CANDIDATES);
  if (candidates.length === 0) {
    return [];
  }
  const userId = await userIdPromise;
  const [own, wheres, shown] = await Promise.all([
    ownFilmsState(userId, candidates.map((film) => film.tmdbId)).catch(() => NOTHING_OWN),
    Promise.all(candidates.map((film) => getSagaPartWhere(userId, film.tmdbId).catch(() => null))),
    shownPromise,
  ]);
  const whereOf = new Map<number, SagaPartWhere>();
  candidates.forEach((film, index) => {
    const where = wheres[index];
    if (where?.kind === "mine") {
      whereOf.set(film.tmdbId, where);
    }
  });
  return pickSimilar(candidates, tmdbId, own.watched, new Set(whereOf.keys()), shown).map((film) => ({
    ...film,
    where: whereOf.get(film.tmdbId)!,
  }));
};
