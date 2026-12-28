import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { catalog, db, verJuntosCards, verJuntosRooms, verJuntosVotes } from "@/db";
import { firstUnvotedIndex, type RoomCard, type VoterKey } from "@/lib/ver-juntos/core";

/** FIL-I68-4: saving, undoing and reading one person's votes. Server only. */

/** Save one vote; changing your mind on the same card replaces it. */
export const castVote = async (cardId: string, voter: VoterKey, yes: boolean): Promise<void> => {
  await db
    .insert(verJuntosVotes)
    .values({ cardId, voter, yes })
    .onConflictDoUpdate({ target: [verJuntosVotes.cardId, verJuntosVotes.voter], set: { yes, createdAt: new Date() } });
};

/**
 * Remove the voter's latest vote in the room's current round; returns that card id, or null when none.
 * With `cardId` it removes that card's vote and no other: the screen says which one it is taking back,
 * so an earlier answer never goes in its place (FIL-141).
 */
export const undoLastVote = async (roomId: string, voter: VoterKey, cardId?: string): Promise<string | null> => {
  const room = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, roomId) });
  if (!room) return null;
  const cards = await db
    .select({ id: verJuntosCards.id })
    .from(verJuntosCards)
    .where(and(eq(verJuntosCards.roomId, roomId), eq(verJuntosCards.round, room.round)));
  if (cards.length === 0) return null;
  if (cardId !== undefined) {
    if (!cards.some((card) => card.id === cardId)) return null;
    await db.delete(verJuntosVotes).where(and(eq(verJuntosVotes.cardId, cardId), eq(verJuntosVotes.voter, voter)));
    return cardId;
  }
  const [last] = await db
    .select({ cardId: verJuntosVotes.cardId })
    .from(verJuntosVotes)
    .where(and(eq(verJuntosVotes.voter, voter), inArray(verJuntosVotes.cardId, cards.map((c) => c.id))))
    .orderBy(desc(verJuntosVotes.createdAt))
    .limit(1);
  if (!last) return null;
  await db.delete(verJuntosVotes).where(and(eq(verJuntosVotes.cardId, last.cardId), eq(verJuntosVotes.voter, voter)));
  return last.cardId;
};

/** `voted` goes from the first answer to the last one. */
export type DeckView = { round: number; cards: RoomCard[]; voted: string[]; index: number | null };

/** The room's current deck in order, what this voter already answered and where to resume. */
export const loadDeckFor = async (roomId: string, voter: VoterKey): Promise<DeckView> => {
  const room = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, roomId) });
  if (!room) return { round: 0, cards: [], voted: [], index: null };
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
    .where(and(eq(verJuntosCards.roomId, roomId), eq(verJuntosCards.round, room.round)))
    .orderBy(asc(verJuntosCards.position));
  const cards: RoomCard[] = rows.map((row) => ({ ...row, source: row.source === "plataformas" ? "plataformas" : "ambos" }));
  const mine = cards.length
    ? await db
        .select({ cardId: verJuntosVotes.cardId })
        .from(verJuntosVotes)
        .where(and(eq(verJuntosVotes.voter, voter), inArray(verJuntosVotes.cardId, cards.map((c) => c.id))))
        .orderBy(asc(verJuntosVotes.createdAt))
    : [];
  const voted = mine.map((m) => m.cardId);
  return { round: room.round, cards, voted, index: firstUnvotedIndex(cards.map((c) => c.id), new Set(voted)) };
};
