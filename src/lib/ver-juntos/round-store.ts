import { and, eq } from "drizzle-orm";
import { db, verJuntosRooms } from "@/db";
import { buildDeck } from "@/lib/ver-juntos/deck-store";
import { loadRoomStatus } from "@/lib/ver-juntos/match-store";

/**
 * FIL-I68-6 · another round: 20 new cards that never repeat an earlier one of the room.
 * Only once the current round has its result, and only one press counts: when both people press
 * at once the room moves a single round (the update is conditional on the round they saw).
 */
export const startNextRound = async (roomId: string): Promise<{ started: boolean; round: number }> => {
  const room = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, roomId) });
  if (!room) return { started: false, round: 0 };
  const status = await loadRoomStatus(roomId, "host");
  if (status?.state !== "resultado") return { started: false, round: room.round };
  const next = room.round + 1;
  const moved = await db
    .update(verJuntosRooms)
    .set({ round: next })
    .where(and(eq(verJuntosRooms.id, roomId), eq(verJuntosRooms.round, room.round)))
    .returning({ id: verJuntosRooms.id });
  if (moved.length === 0) {
    // The other person pressed first: the room is already on the new round.
    const [current] = await db.select({ round: verJuntosRooms.round }).from(verJuntosRooms).where(eq(verJuntosRooms.id, roomId));
    return { started: false, round: current?.round ?? room.round };
  }
  const cards = await buildDeck(roomId, next);
  if (cards.length === 0) {
    // Nothing new left to offer: stay on the finished round instead of an empty one.
    await db.update(verJuntosRooms).set({ round: room.round }).where(eq(verJuntosRooms.id, roomId));
    return { started: false, round: room.round };
  }
  return { started: true, round: next };
};
