import { and, asc, eq, inArray } from "drizzle-orm";
import { catalog, db, users, verJuntosCards, verJuntosRooms, verJuntosVotes } from "@/db";
import { streamingPlatformsOf } from "@/lib/cine";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";
import type { RoomMatch, RoomResult, RoomState, Voter } from "@/lib/ver-juntos/core";
import { commonPlatform, compatibilityOf, matchedCardIds, roomStateOf, type CardVotes } from "@/lib/ver-juntos/match";

/**
 * FIL-I68-5 · the room's progress and result, from the database. Both functions return only what
 * the pair may see: how many cards each one answered, the share they agree on and the cards both
 * said yes to. A single vote of the other person is read here and never leaves.
 */

type Round = {
  joined: boolean;
  round: number;
  hostUserId: string | null;
  guestUserId: string | null;
  cards: Array<{ id: string; catalogId: string; position: number; source: string }>;
  votes: CardVotes;
  hostVoted: number;
  guestVoted: number;
};

const loadRound = async (roomId: string): Promise<Round | null> => {
  const room = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, roomId) });
  if (!room) return null;
  const cards = await db
    .select({ id: verJuntosCards.id, catalogId: verJuntosCards.catalogId, position: verJuntosCards.position, source: verJuntosCards.source })
    .from(verJuntosCards)
    .where(and(eq(verJuntosCards.roomId, roomId), eq(verJuntosCards.round, room.round)))
    .orderBy(asc(verJuntosCards.position));
  const rows = cards.length
    ? await db
        .select({ cardId: verJuntosVotes.cardId, voter: verJuntosVotes.voter, yes: verJuntosVotes.yes })
        .from(verJuntosVotes)
        .where(inArray(verJuntosVotes.cardId, cards.map((c) => c.id)))
    : [];
  const votes: CardVotes = new Map();
  let hostVoted = 0;
  let guestVoted = 0;
  for (const row of rows) {
    const entry = votes.get(row.cardId) ?? {};
    if (row.voter === "host") {
      entry.host = row.yes;
      hostVoted += 1;
    } else if (row.voter === "guest") {
      entry.guest = row.yes;
      guestVoted += 1;
    }
    votes.set(row.cardId, entry);
  }
  return {
    joined: room.joinedAt != null,
    round: room.round,
    hostUserId: room.hostUserId,
    guestUserId: room.guestUserId,
    cards,
    votes,
    hostVoted,
    guestVoted,
  };
};

export type RoomStatus = {
  state: RoomState;
  total: number;
  /** Cards this person answered. */
  mine: number;
  /** Cards the other one answered: a count, never which ones or how. */
  theirs: number;
};

export const loadRoomStatus = async (roomId: string, viewer: Voter): Promise<RoomStatus | null> => {
  const round = await loadRound(roomId);
  if (!round) return null;
  const progress = { joined: round.joined, total: round.cards.length, hostVoted: round.hostVoted, guestVoted: round.guestVoted };
  return {
    state: roomStateOf(progress, viewer),
    total: progress.total,
    mine: viewer === "host" ? round.hostVoted : round.guestVoted,
    theirs: viewer === "host" ? round.guestVoted : round.hostVoted,
  };
};

const platformsOf = async (userId: string | null) => {
  if (!userId) return [];
  const [row] = await db.select({ streamingPlatforms: users.streamingPlatforms }).from(users).where(eq(users.id, userId));
  return parseStoredStreamingPlatforms(row?.streamingPlatforms);
};

/** How many cards the closest list shows when nobody matched. */
const CLOSEST_COUNT = 2;

/**
 * The result of the current round. With no match, «closest» lists the first cards of the deck from
 * Quiero ver of both: chosen from the deck alone so it says nothing about anyone's votes.
 */
export const loadRoomResult = async (roomId: string): Promise<RoomResult | null> => {
  const round = await loadRound(roomId);
  if (!round) return null;
  const ids = round.cards.map((c) => c.id);
  const [hostPlatforms, guestPlatforms, films] = await Promise.all([
    platformsOf(round.hostUserId),
    platformsOf(round.guestUserId),
    round.cards.length
      ? db
          .select({
            id: catalog.id,
            name: catalog.name,
            year: catalog.year,
            posterPath: catalog.posterPath,
            kind: catalog.kind,
            tmdbId: catalog.tmdbId,
            watchProvidersMx: catalog.watchProvidersMx,
          })
          .from(catalog)
          .where(inArray(catalog.id, round.cards.map((c) => c.catalogId)))
      : [],
  ]);
  const filmOf = new Map(films.map((film) => [film.id, film]));
  const toMatch = (cardId: string): RoomMatch | null => {
    const card = round.cards.find((c) => c.id === cardId);
    const film = card ? filmOf.get(card.catalogId) : undefined;
    if (!card || !film) return null;
    const platformKey = commonPlatform(hostPlatforms, guestPlatforms, streamingPlatformsOf(film.watchProvidersMx));
    return {
      cardId,
      title: film.name,
      year: film.year,
      posterPath: film.posterPath,
      kind: film.kind,
      tmdbId: film.tmdbId,
      platformKey,
      platform: platformKey ? PLATFORM_SERVICE_LABEL[platformKey] : null,
    };
  };
  const matches = matchedCardIds(ids, round.votes).flatMap((id) => toMatch(id) ?? []);
  const closest =
    matches.length > 0
      ? []
      : [...round.cards]
          .sort((a, b) => Number(b.source === "ambos") - Number(a.source === "ambos") || a.position - b.position)
          .slice(0, CLOSEST_COUNT)
          .flatMap((card) => toMatch(card.id) ?? []);
  return { compatibility: compatibilityOf(ids, round.votes), matches, closest };
};
