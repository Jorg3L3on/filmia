import { createHash, randomBytes } from "node:crypto";
import { createId } from "@paralleldrive/cuid2";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, verJuntosRooms } from "@/db";
import { expiresAtOf, GUEST_COOKIE, isExpired } from "@/lib/ver-juntos/core";

export { GUEST_COOKIE };

/**
 * FIL-I68-2 · the one-use link of a room for two. The token is 32 random bytes; the table keeps
 * its sha256 to find the room and, since FIL-IDEA46, the token itself so the room screen shows the link again. It works for 48 hours and for one person: the first to join consumes it.
 */

export const INVITE_PATH = "/unirse-sala";

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

export const hashInviteToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const newInviteToken = () => randomBytes(32).toString("base64url");
export const newGuestKey = () => randomBytes(24).toString("base64url");
export const inviteLinkPath = (token: string) => `${INVITE_PATH}/${token}`;

export type InviteState = "abierto" | "usado" | "caducado" | "no-existe";
export type JoinFailure = "usado" | "caducado" | "no-existe" | "propio";
export type Joiner = { userId?: string | null; guestKey?: string | null };

/** A new room for `hostUserId` and the only moment its token exists in the clear. */
export const createRoomInvite = async (hostUserId: string, now = new Date()) => {
  const token = newInviteToken();
  const roomId = createId();
  const expiresAt = expiresAtOf(now);
  await db.insert(verJuntosRooms).values({ id: roomId, hostUserId, tokenHash: hashInviteToken(token), token, expiresAt, createdAt: now });
  return { roomId, token, path: inviteLinkPath(token), expiresAt };
};

/** What a link says right now, without consuming it. */
export const readInvite = async (token: string, now = new Date()) => {
  if (!TOKEN_SHAPE.test(token)) return { state: "no-existe" as InviteState, room: null };
  const room = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.tokenHash, hashInviteToken(token)) });
  if (!room) return { state: "no-existe" as InviteState, room: null };
  if (room.joinedAt) return { state: "usado" as InviteState, room };
  if (isExpired(room.expiresAt, now)) return { state: "caducado" as InviteState, room };
  return { state: "abierto" as InviteState, room };
};

/** Whether this person is already in the room behind the link (host or the guest who used it). */
export const isRoomMember = (room: { hostUserId: string | null; guestUserId: string | null; guestKey: string | null }, who: Joiner) =>
  (!!who.userId && (who.userId === room.hostUserId || who.userId === room.guestUserId)) ||
  (!!who.guestKey && who.guestKey === room.guestKey);

/**
 * The guest opens the link: it is consumed in one atomic update, so of two people at the same
 * moment only one gets in. A used or expired link answers with the reason.
 */
export const joinRoomByToken = async (
  token: string,
  who: Joiner,
  now = new Date(),
): Promise<{ ok: true; roomId: string } | { ok: false; reason: JoinFailure }> => {
  const current = await readInvite(token, now);
  if (current.state !== "abierto") return { ok: false, reason: current.state };
  if (who.userId && who.userId === current.room!.hostUserId) return { ok: false, reason: "propio" };
  if (!who.userId && !who.guestKey) return { ok: false, reason: "no-existe" };
  const [won] = await db
    .update(verJuntosRooms)
    .set({ joinedAt: now, guestUserId: who.userId ?? null, guestKey: who.userId ? null : (who.guestKey ?? null) })
    .where(and(eq(verJuntosRooms.tokenHash, hashInviteToken(token)), isNull(verJuntosRooms.joinedAt), gt(verJuntosRooms.expiresAt, now)))
    .returning({ id: verJuntosRooms.id });
  if (!won) {
    const after = await readInvite(token, now);
    return { ok: false, reason: after.state === "abierto" ? "usado" : after.state };
  }
  return { ok: true, roomId: won.id };
};
