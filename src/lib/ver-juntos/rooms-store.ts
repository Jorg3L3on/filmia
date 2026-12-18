import { and, desc, eq, gt, or } from "drizzle-orm";
import { db, users, verJuntosRooms } from "@/db";
import { GUEST_NAME, type OpenRoom, type RoomProgress, type Voter } from "@/lib/ver-juntos/core";
import { loadRoomStatus } from "@/lib/ver-juntos/match-store";

/** How many open rooms «Tus salas» lists. */
export const OPEN_ROOMS_LIMIT = 10;

/** FIL-IDEA46 · the rooms of this account that have not expired, newest first, with the step each is on. */
export const loadOpenRooms = async (userId: string, now = new Date()): Promise<OpenRoom[]> => {
  const rows = await db
    .select()
    .from(verJuntosRooms)
    .where(and(or(eq(verJuntosRooms.hostUserId, userId), eq(verJuntosRooms.guestUserId, userId)), gt(verJuntosRooms.expiresAt, now)))
    .orderBy(desc(verJuntosRooms.createdAt))
    .limit(OPEN_ROOMS_LIMIT);
  return Promise.all(
    rows.map(async (room) => {
      const viewer: Voter = room.hostUserId === userId ? "host" : "guest";
      const otherId = viewer === "host" ? room.guestUserId : room.hostUserId;
      const [status, other] = await Promise.all([
        loadRoomStatus(room.id, viewer),
        otherId ? db.select({ name: users.name }).from(users).where(eq(users.id, otherId)).then((r) => r[0]) : null,
      ]);
      const partner = !room.joinedAt && viewer === "host" ? null : (other?.name ?? GUEST_NAME);
      return {
        id: room.id,
        partner,
        state: status?.state ?? "esperando-invitado",
        round: room.round,
        expiresAt: room.expiresAt.toISOString(),
      };
    }),
  );
};

/** FIL-IDEA46 · the progress line of the swipe screen: counts only. */
export const loadRoomProgress = async (roomId: string, viewer: Voter): Promise<RoomProgress | null> => {
  const [room, status] = await Promise.all([
    db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, roomId) }),
    loadRoomStatus(roomId, viewer),
  ]);
  if (!room || !status) return null;
  return { total: status.total, mine: status.mine, theirs: status.theirs, joined: room.joinedAt != null };
};
