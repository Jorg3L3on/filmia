import { createId } from "@paralleldrive/cuid2";
import { and, desc, eq, inArray, isNotNull, lt, notExists, sql } from "drizzle-orm";
import { catalog, db, listItems, lists, titles, tonightRecos, users, verJuntosCards, verJuntosRooms, verJuntosVotes } from "@/db";
import { loadUserAffinity } from "@/lib/affinity-store";
import { streamingPlatformsOf } from "@/lib/cine";
import { parseStoredTmdbGenres } from "@/lib/diary-picks";
import { WATCHLIST_SLUG } from "@/lib/lists";
import { parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";
import { parseStoredKeywords, parseStoredPeople } from "@/lib/tonight-store";
import { filmAsTitle } from "@/lib/tonight/affinity";
import type { GroupMember } from "@/lib/tonight/group";
import { DECK_SIZE, NEXT_ROUND_SIZE, type CardSource, type RoomCard } from "@/lib/ver-juntos/core";
import { composeDeck, type DeckCandidate } from "@/lib/ver-juntos/deck";

/**
 * FIL-I68-3 · loads what the deck needs (both libraries, both «Quiero ver», the candidates) and
 * stores the deck once: the first call writes it, every later call (either person) reads the
 * same rows. Everything comes from the database; no TMDB call.
 */

/** Suggestions taken from each person's nightly pool, as «Qué vemos juntos» does. */
const RECO_PER_MEMBER = 60;
/** The most-voted titles with a flatrate offer in Mexico: enough to fill a deck on any platform pair. */
const CATALOG_POOL = 800;

const filmColumns = {
  id: catalog.id,
  name: catalog.name,
  kind: catalog.kind,
  year: catalog.year,
  imdbRating: catalog.imdbRating,
  imdbVotes: catalog.imdbVotes,
  tmdbGenres: catalog.tmdbGenres,
  tmdbKeywords: catalog.tmdbKeywords,
  tmdbPeople: catalog.tmdbPeople,
  originalLanguage: catalog.originalLanguage,
  watchProvidersMx: catalog.watchProvidersMx,
};

type FilmRow = {
  id: string;
  name: string;
  kind: "MOVIE" | "SERIES";
  year: number | null;
  imdbRating: number | null;
  imdbVotes: number | null;
  tmdbGenres: unknown;
  tmdbKeywords: unknown;
  tmdbPeople: unknown;
  originalLanguage: string | null;
  watchProvidersMx: unknown;
};

const hasFlatrate = sql`CASE WHEN jsonb_typeof(${catalog.watchProvidersMx}->'flatrate') = 'array' THEN jsonb_array_length(${catalog.watchProvidersMx}->'flatrate') ELSE 0 END > 0`;

const toCandidate = (row: FilmRow, inBoth: boolean): DeckCandidate => ({
  catalogId: row.id,
  inList: false,
  inBoth,
  platforms: streamingPlatformsOf(row.watchProvidersMx),
  popularity: row.imdbVotes ?? 0,
  title: filmAsTitle({
    id: row.id,
    name: row.name,
    kind: row.kind,
    year: row.year,
    imdbRating: row.imdbRating,
    imdbVotes: row.imdbVotes,
    genres: parseStoredTmdbGenres(row.tmdbGenres),
    keywords: parseStoredKeywords(row.tmdbKeywords),
    people: parseStoredPeople(row.tmdbPeople),
    originalLanguage: row.originalLanguage,
  }),
});

const memberOf = async (userId: string | null, id: string): Promise<GroupMember> => {
  if (!userId) {
    // A guest without an account: no library, no platforms, so they narrow nothing.
    return { id, name: "Invitado", scorer: null, watched: new Set(), platforms: [] };
  }
  const [affinity, [user], watchedRows] = await Promise.all([
    loadUserAffinity(userId),
    db.select({ name: users.name, streamingPlatforms: users.streamingPlatforms }).from(users).where(eq(users.id, userId)),
    db
      .select({ catalogId: titles.catalogId })
      .from(titles)
      .where(and(eq(titles.userId, userId), isNotNull(titles.watchedAt))),
  ]);
  return {
    id,
    name: user?.name ?? "Alguien",
    scorer: affinity.scorer,
    watched: new Set(watchedRows.map((row) => row.catalogId)),
    platforms: parseStoredStreamingPlatforms(user?.streamingPlatforms),
  };
};

const queueOf = async (userId: string | null): Promise<FilmRow[]> =>
  userId
    ? db
        .select(filmColumns)
        .from(listItems)
        .innerJoin(lists, eq(lists.id, listItems.listId))
        .innerJoin(catalog, eq(catalog.id, listItems.catalogId))
        .where(and(eq(lists.userId, userId), eq(lists.slug, WATCHLIST_SLUG)))
    : [];

/** The deck of a pair, from the database. Not stored: `buildDeck` stores it. */
export const loadDeckEntries = async (
  hostUserId: string | null,
  guestUserId: string | null,
  size: number,
  exclude: ReadonlySet<string>,
) => {
  const [host, guest, hostQueue, guestQueue, pooled] = await Promise.all([
    memberOf(hostUserId, "host"),
    memberOf(guestUserId, "guest"),
    queueOf(hostUserId),
    queueOf(guestUserId),
    (async () => {
      const ids = [hostUserId, guestUserId].filter((id): id is string => id != null);
      const [recos, popular] = await Promise.all([
        ids.length
          ? db
              .select(filmColumns)
              .from(tonightRecos)
              .innerJoin(catalog, eq(catalog.id, tonightRecos.catalogId))
              .where(and(inArray(tonightRecos.userId, ids), lt(tonightRecos.rank, RECO_PER_MEMBER)))
          : [],
        db
          .select(filmColumns)
          .from(catalog)
          .where(and(isNotNull(catalog.watchProvidersMx), hasFlatrate))
          .orderBy(sql`${catalog.imdbVotes} DESC NULLS LAST`, desc(catalog.id))
          .limit(CATALOG_POOL),
      ]);
      return [...recos, ...popular];
    })(),
  ]);

  const guestQueued = new Set(guestQueue.map((row) => row.id));
  const inBoth = new Set(hostQueue.filter((row) => guestQueued.has(row.id)).map((row) => row.id));
  const rows = new Map<string, FilmRow>();
  for (const row of [...hostQueue, ...pooled]) {
    rows.set(row.id, row);
  }
  const candidates = [...rows.values()].map((row) => toCandidate(row, inBoth.has(row.id)));
  return composeDeck([host, guest], candidates, size, exclude);
};

const cardsOf = async (roomId: string, round: number): Promise<RoomCard[]> => {
  const rows = await db
    .select({
      id: verJuntosCards.id,
      catalogId: verJuntosCards.catalogId,
      position: verJuntosCards.position,
      source: verJuntosCards.source,
      title: catalog.name,
      year: catalog.year,
      posterPath: catalog.posterPath,
    })
    .from(verJuntosCards)
    .innerJoin(catalog, eq(catalog.id, verJuntosCards.catalogId))
    .where(and(eq(verJuntosCards.roomId, roomId), eq(verJuntosCards.round, round)))
    .orderBy(verJuntosCards.position);
  return rows.map((row) => ({ ...row, source: row.source as CardSource }));
};

/**
 * The same cards in the same order for both people. FIL-IDEA46: round 1 is stored when the room is
 * created (from the host's taste alone) and redone by `rebuildDeckOnJoin` when the guest arrives; later calls (and the other person's) read it back. Round 1 has 24 cards, the
 * next rounds 20 that never repeat an earlier card.
 */
export const buildDeck = async (roomId: string, round = 1): Promise<RoomCard[]> => {
  const existing = await cardsOf(roomId, round);
  if (existing.length > 0) {
    return existing;
  }
  const [room] = await db.select().from(verJuntosRooms).where(eq(verJuntosRooms.id, roomId));
  if (!room) {
    throw new Error("ver-juntos: the room does not exist");
  }
  // A group never fills `joinedAt`: its people are in VerJuntosMember.
  if (room.capacity <= 2 && !room.joinedAt && round !== 1) {
    throw new Error("ver-juntos: a next round needs both people in the room");
  }
  const earlier = await db.select({ catalogId: verJuntosCards.catalogId }).from(verJuntosCards).where(eq(verJuntosCards.roomId, roomId));
  const entries = await loadDeckEntries(
    room.hostUserId,
    room.guestUserId,
    round === 1 ? DECK_SIZE : NEXT_ROUND_SIZE,
    new Set(earlier.map((row) => row.catalogId)),
  );
  if (entries.length > 0) {
    // Two people opening at once: the unique (room, round, position) index keeps the first deck.
    await db
      .insert(verJuntosCards)
      .values(entries.map((entry, index) => ({ id: createId(), roomId, round, position: index + 1, catalogId: entry.catalogId, source: entry.source })))
      .onConflictDoNothing();
  }
  return cardsOf(roomId, round);
};

/**
 * FIL-IDEA46 · the guest just joined: redo round 1 with the taste of both, unless the host already
 * voted on it (their votes are kept, so the deck stays). Answers whether it was redone.
 */
export const rebuildDeckOnJoin = async (roomId: string): Promise<boolean> => {
  const [room] = await db.select({ round: verJuntosRooms.round }).from(verJuntosRooms).where(eq(verJuntosRooms.id, roomId));
  if (!room || room.round !== 1) return false;
  const cards = await db.select({ id: verJuntosCards.id }).from(verJuntosCards).where(and(eq(verJuntosCards.roomId, roomId), eq(verJuntosCards.round, 1)));
  if (cards.length > 0) {
    // One statement asks and deletes, so a vote saved at that very moment keeps its cards (FIL-141).
    const cardIds = cards.map((card) => card.id);
    const votedOn = db.select({ cardId: verJuntosVotes.cardId }).from(verJuntosVotes).where(inArray(verJuntosVotes.cardId, cardIds));
    const removed = await db
      .delete(verJuntosCards)
      .where(and(inArray(verJuntosCards.id, cardIds), notExists(votedOn)))
      .returning({ id: verJuntosCards.id });
    if (removed.length === 0) return false;
  }
  await buildDeck(roomId, 1);
  return true;
};
