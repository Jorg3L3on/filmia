import { createId } from "@paralleldrive/cuid2";
import { and, eq, inArray } from "drizzle-orm";
import { catalog, db, listItems, listMembers, lists, titles, users, type Platform, type TitleKind } from "@/db";
import { catalogIdFor } from "@/lib/catalog";
import { ensureDefaultLists, WATCHLIST_SLUG } from "@/lib/lists";
import { STREAMING_PLATFORM_TMDB } from "@/lib/streaming-platforms";

/**
 * Fixtures for DB-backed tests on the LOCAL database. Every id is prefixed with the suite's
 * tag so `cleanup` removes exactly what the suite created.
 */
/**
 * TMDB's real ids for the Spanish genre names tests use, so code that reads genres by id (the
 * the free tone reader, FIL-I62) sees a «Comedia» as Comedy (35), not Drama. Unknown names keep
 * the old positional id.
 */
const TMDB_GENRE_IDS: Record<string, number> = {
  "Acción": 28,
  "Aventura": 12,
  "Animación": 16,
  "Comedia": 35,
  "Crimen": 80,
  "Documental": 99,
  "Drama": 18,
  "Familia": 10751,
  "Fantasía": 14,
  "Historia": 36,
  "Terror": 27,
  "Música": 10402,
  "Misterio": 9648,
  "Romance": 10749,
  "Ciencia ficción": 878,
  "Suspense": 53,
  "Bélica": 10752,
  "Western": 37,
};

/**
 * FIL-87 · each seeder takes its own block of fake TMDB ids. Suites run in parallel processes and
 * the catalog id is a hash of the TMDB id, so two suites whose ranges overlapped inserted the same
 * catalog row («duplicate key»). Blocks never overlap; two suites share one only if they draw the
 * same of 500 000. Ids stay at 9 digits, the most the app accepts in `tmdb:movie:<id>`.
 */
const TMDB_BLOCK = 200;
const TMDB_BASE = 900_000_000;
const TMDB_BLOCKS = (1_000_000_000 - TMDB_BASE) / TMDB_BLOCK;

export const seeder = (tag: string) => {
  const userIds: string[] = [];
  const catalogIds: string[] = [];
  const tmdbStart = TMDB_BASE + Math.floor(Math.random() * TMDB_BLOCKS) * TMDB_BLOCK;
  let tmdbSeq = tmdbStart;

  const user = async (name: string, platforms: Platform[] = []) => {
    const id = `${tag}-${name.toLowerCase()}-${createId().slice(0, 6)}`;
    await db.insert(users).values({
      id,
      email: `${id}@filmia.test`,
      name,
      streamingPlatforms: platforms,
      onboardedAt: new Date(),
    });
    userIds.push(id);
    await ensureDefaultLists(id);
    return id;
  };

  const film = async (input: {
    name: string;
    kind?: TitleKind;
    runtime?: number | null;
    platforms?: Platform[];
    genres?: string[];
    year?: number;
  }) => {
    if (tmdbSeq >= tmdbStart + TMDB_BLOCK) throw new Error(`seeder ${tag}: more than ${TMDB_BLOCK} films`);
    const tmdbId = tmdbSeq++;
    const kind = input.kind ?? "MOVIE";
    const id = catalogIdFor(kind, tmdbId);
    await db.insert(catalog).values({
      id,
      tmdbId,
      kind,
      name: input.name,
      year: input.year ?? 2020,
      runtimeMinutes: input.runtime ?? null,
      posterPath: `/${tag}.jpg`,
      tmdbGenres: (input.genres ?? ["Drama"]).map((name, index) => ({ id: TMDB_GENRE_IDS[name] ?? 18 + index, name })),
      watchProvidersMx: {
        link: null,
        flatrate: (input.platforms ?? []).map((platform) => ({
          providerId: STREAMING_PLATFORM_TMDB[platform].providerIds[0],
          name: platform,
          logoPath: null,
          logoUrl: null,
        })),
        rent: [],
        buy: [],
      },
      watchProvidersFetchedAt: new Date(),
    });
    catalogIds.push(id);
    return { catalogId: id, tmdbId, kind };
  };

  const title = async (userId: string, catalogId: string, fields: { watchedAt?: Date; rating?: number } = {}) => {
    const id = createId();
    await db.insert(titles).values({ id, userId, catalogId, ...fields });
    return id;
  };

  const listOf = async (userId: string, slug: string) =>
    (await db.query.lists.findFirst({ where: and(eq(lists.userId, userId), eq(lists.slug, slug)) }))!;

  const queue = async (userId: string, catalogId: string, position = 0) => {
    const watchlist = await listOf(userId, WATCHLIST_SLUG);
    await db.insert(listItems).values({ listId: watchlist.id, catalogId, addedByUserId: userId, position });
  };

  const collection = async (ownerId: string, name: string, members: { userId: string; role: "EDITOR" | "VIEWER" }[] = []) => {
    const id = createId();
    await db.insert(lists).values({ id, userId: ownerId, name, kind: "COLLECTION", slug: `${tag}-${id.slice(0, 6)}` });
    for (const member of members) await db.insert(listMembers).values({ listId: id, ...member });
    return id;
  };

  const addToList = async (listId: string, catalogId: string, addedBy: string, position = 0) => {
    await db.insert(listItems).values({ listId, catalogId, addedByUserId: addedBy, position });
  };

  const cleanup = async () => {
    if (userIds.length) await db.delete(users).where(inArray(users.id, userIds));
    if (catalogIds.length) await db.delete(catalog).where(inArray(catalog.id, catalogIds));
  };

  return { user, film, title, queue, collection, addToList, listOf, cleanup };
};
