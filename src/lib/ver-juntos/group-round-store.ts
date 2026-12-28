import { and, eq } from "drizzle-orm";
import { db, verJuntosRooms } from "@/db";
import { isExpired } from "@/lib/ver-juntos/core";
import { buildDeck } from "@/lib/ver-juntos/deck-store";
import { loadGroupResult, type Viewer } from "@/lib/ver-juntos/group-result-store";

/**
 * FIL-I94-3 · the next round of a group room. It opens once at least two people finished the round
 * the screen showed; when someone pressed first, the room is already there and nobody moves it twice.
 * `seenRound` is the round the person saw: a late person who sees a newer one just goes in.
 */
export const startGroupRound = async (roomId: string, viewer: Viewer, seenRound: number): Promise<{ ok: boolean; started: boolean }> => {
  const room = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, roomId) });
  if (!room || isExpired(room.expiresAt, new Date())) return { ok: false, started: false };
  const result = await loadGroupResult(roomId, viewer);
  if (result.state === "sin-sala") return { ok: false, started: false };
  if (room.round > seenRound) return { ok: true, started: false };
  if (result.state !== "resultado") return { ok: true, started: false };
  const moved = await db
    .update(verJuntosRooms)
    .set({ round: room.round + 1 })
    .where(and(eq(verJuntosRooms.id, roomId), eq(verJuntosRooms.round, room.round)))
    .returning({ id: verJuntosRooms.id });
  if (moved.length === 0) return { ok: true, started: false };
  const cards = await buildDeck(roomId, room.round + 1);
  if (cards.length === 0) {
    await db.update(verJuntosRooms).set({ round: room.round }).where(eq(verJuntosRooms.id, roomId));
    return { ok: false, started: false };
  }
  return { ok: true, started: true };
};
