import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, users, verJuntosRooms } from "@/db";
import { personFirstName } from "@/lib/person-avatar";
import { getLiveSessionUser } from "@/lib/session";
import { GUEST_COOKIE, isExpired, voterOf, type Voter, type VoterKey } from "@/lib/ver-juntos/core";
import { loadGroupMember } from "@/lib/ver-juntos/group-store";

/**
 * FIL-141 · the seat of whoever is asking, in a room for two or in a group: the key their votes are
 * saved under and whether they opened the room. Never anyone else's.
 */
export type RoomSeat = {
  roomId: string;
  round: number;
  /** Opened the room: the only one who may close it. */
  isHost: boolean;
  /** Has an account, so the pages behind the session are open to them. */
  signedIn: boolean;
  createdAt: Date;
} & ({ group: false; voter: Voter } | { group: true; voter: VoterKey; memberId: string });

/** Null when the room does not exist, ran out, was closed, or this person is not in it. */
export const loadSeat = async (roomId: string, now = new Date()): Promise<RoomSeat | null> => {
  const room = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, roomId) });
  if (!room || isExpired(room.expiresAt, now)) return null;
  const user = await getLiveSessionUser();
  const who = { userId: user?.id ?? null, guestKey: (await cookies()).get(GUEST_COOKIE)?.value ?? null };
  const base = {
    roomId,
    round: room.round,
    isHost: who.userId != null && room.hostUserId === who.userId,
    signedIn: user != null,
    createdAt: room.createdAt,
  };
  if (room.capacity > 2) {
    const member = await loadGroupMember(roomId, who);
    return member ? { ...base, group: true, voter: member.voter, memberId: member.id } : null;
  }
  const voter = voterOf(room, who);
  return voter ? { ...base, group: false, voter } : null;
};

/** First name of the other person of a room for two; null while nobody joined or they have no account. */
export const loadPartnerName = async (roomId: string, viewer: Voter): Promise<string | null> => {
  const room = await db.query.verJuntosRooms.findFirst({
    where: eq(verJuntosRooms.id, roomId),
    columns: { hostUserId: true, guestUserId: true },
  });
  const other = viewer === "host" ? room?.guestUserId : room?.hostUserId;
  if (!other) return null;
  const [row] = await db.select({ name: users.name }).from(users).where(eq(users.id, other));
  return row?.name?.trim() ? personFirstName(row.name) : null;
};

/** Who opened the room, for the invitation; null when the account is gone or has no name. */
export const loadHostName = async (hostUserId: string | null): Promise<string | null> => {
  if (!hostUserId) return null;
  const [row] = await db.select({ name: users.name }).from(users).where(eq(users.id, hostUserId));
  return row?.name?.trim() || null;
};
