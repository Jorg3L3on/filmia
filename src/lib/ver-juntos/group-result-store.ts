import { and, asc, eq, inArray } from "drizzle-orm";
import { catalog, db, users, verJuntosCards, verJuntosMembers, verJuntosRooms, verJuntosVotes } from "@/db";
import type { Platform } from "@/db/enums";
import { streamingPlatformsOf } from "@/lib/cine";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";
import type { RoomMatch } from "@/lib/ver-juntos/core";
import { groupResultOf, hasFinished, type CardScore, type GroupVotes } from "@/lib/ver-juntos/group-result";
import { MIN_FINISHED_FOR_RESULT } from "@/lib/ver-juntos/group";

/**
 * FIL-I94-3 · the result of the current round of a room, in two levels, for the person looking at it.
 * It returns counts and the cards; the answer of one person never leaves.
 */

export type ScoredMatch = { match: RoomMatch; yes: number; of: number };

export type GroupRoomResult =
  | { state: "sin-sala" }
  | { state: "esperando"; finished: number; round: number; mineFinished: boolean }
  | {
      state: "resultado";
      round: number;
      finished: number;
      everyone: ScoredMatch[];
      casi: ScoredMatch[];
      liked: ScoredMatch[];
      /** This person has not finished the round the others already closed. */
      late: boolean;
    };

/** Who is looking: an account or the cookie key of a guest. */
export type Viewer = { userId: string | null; guestKey: string | null };

export const loadGroupResult = async (roomId: string, viewer: Viewer): Promise<GroupRoomResult> => {
  const room = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, roomId) });
  if (!room) return { state: "sin-sala" };
  const members = await db.select().from(verJuntosMembers).where(eq(verJuntosMembers.roomId, roomId)).orderBy(asc(verJuntosMembers.joinedAt));
  const me = members.find((m) => (viewer.userId && m.userId === viewer.userId) || (viewer.guestKey && m.guestKey === viewer.guestKey));
  if (!me) return { state: "sin-sala" };
  const cards = await db
    .select({ id: verJuntosCards.id, catalogId: verJuntosCards.catalogId })
    .from(verJuntosCards)
    .where(and(eq(verJuntosCards.roomId, roomId), eq(verJuntosCards.round, room.round)))
    .orderBy(asc(verJuntosCards.position));
  const cardIds = cards.map((c) => c.id);
  const rows = cardIds.length
    ? await db.select({ cardId: verJuntosVotes.cardId, voter: verJuntosVotes.voter, yes: verJuntosVotes.yes }).from(verJuntosVotes).where(inArray(verJuntosVotes.cardId, cardIds))
    : [];
  const votes: GroupVotes = new Map();
  for (const row of rows) votes.set(row.cardId, (votes.get(row.cardId) ?? new Map()).set(row.voter, row.yes));
  const result = groupResultOf(cardIds, votes, members.map((m) => m.voter));
  if (result.finished < MIN_FINISHED_FOR_RESULT) return { state: "esperando", finished: result.finished, round: room.round, mineFinished: hasFinished(me.voter, cardIds, votes) };

  const finishedMembers = members.filter((m) => hasFinished(m.voter, cardIds, votes));
  const lists = await Promise.all(
    finishedMembers.map(async (m) => {
      if (!m.userId) return [] as Platform[];
      const [row] = await db.select({ streamingPlatforms: users.streamingPlatforms }).from(users).where(eq(users.id, m.userId));
      return parseStoredStreamingPlatforms(row?.streamingPlatforms);
    }),
  );
  const films = await db
    .select({ id: catalog.id, name: catalog.name, year: catalog.year, posterPath: catalog.posterPath, kind: catalog.kind, tmdbId: catalog.tmdbId, watchProvidersMx: catalog.watchProvidersMx })
    .from(catalog)
    .where(inArray(catalog.id, cards.map((c) => c.catalogId)));
  const filmOf = new Map(films.map((f) => [f.id, f]));
  const cardOf = new Map(cards.map((c) => [c.id, c]));
  /** The first service of the title that every person with a list has (an empty list narrows nothing). */
  const sharedPlatform = (onTitle: readonly Platform[]): Platform | null =>
    onTitle.find((p) => lists.every((list) => list.length === 0 || list.includes(p))) ?? null;
  const scored = (list: CardScore[]): ScoredMatch[] =>
    list.flatMap((s) => {
      const card = cardOf.get(s.cardId);
      const film = card ? filmOf.get(card.catalogId) : undefined;
      if (!film) return [];
      const platformKey = sharedPlatform(streamingPlatformsOf(film.watchProvidersMx));
      const match: RoomMatch = {
        cardId: s.cardId,
        title: film.name,
        year: film.year,
        posterPath: film.posterPath,
        kind: film.kind,
        tmdbId: film.tmdbId,
        platformKey,
        platform: platformKey ? PLATFORM_SERVICE_LABEL[platformKey] : null,
      };
      return [{ match, yes: s.yes, of: s.of }];
    });
  return {
    state: "resultado",
    round: room.round,
    finished: result.finished,
    everyone: scored(result.everyone),
    casi: scored(result.casi),
    liked: scored(result.liked),
    late: !hasFinished(me.voter, cardIds, votes),
  };
};
