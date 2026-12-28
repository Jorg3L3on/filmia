import { and, eq, gt } from "drizzle-orm";
import { db, verJuntosRooms } from "@/db";

/**
 * FIL-141 · «Cerrar sala»: the room runs out now, so its link and its screens stop working for
 * everyone, as when the 48 hours pass. Only for whoever opened it. Answers whether it closed.
 */
export const closeRoom = async (roomId: string, hostUserId: string, now = new Date()): Promise<boolean> => {
  const closed = await db
    .update(verJuntosRooms)
    .set({ expiresAt: now })
    .where(and(eq(verJuntosRooms.id, roomId), eq(verJuntosRooms.hostUserId, hostUserId), gt(verJuntosRooms.expiresAt, now)))
    .returning({ id: verJuntosRooms.id });
  return closed.length > 0;
};
