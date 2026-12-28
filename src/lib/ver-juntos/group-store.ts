import { createId } from "@paralleldrive/cuid2";
import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { db, users, verJuntosCards, verJuntosMembers, verJuntosRooms, verJuntosVotes } from "@/db";
import { expiresAtOf, isExpired } from "@/lib/ver-juntos/core";
import { buildDeck } from "@/lib/ver-juntos/deck-store";
import { GROUP_MAX, isRoomFull } from "@/lib/ver-juntos/group";
import { hashInviteToken, inviteLinkPath, newInviteToken, readInvite } from "@/lib/ver-juntos/invite";

/**
 * FIL-I94-2 · the room of 3 to 6 people: one link that never gets spent, a seat per person, and a
 * room screen that shows who is in and how many cards each has answered (counts, never answers).
 */

export const MAX_NAME = 30;
export const cleanName = (raw: string | null | undefined): string => (raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);

export type GroupJoiner = { userId?: string | null; guestKey?: string | null; name?: string | null };
export type GroupJoinFailure = "llena" | "caducado" | "no-existe" | "falta-nombre";

/** A group room for `hostUserId`, with the host already sitting in it. */
export const createGroupRoom = async (hostUserId: string, now = new Date()) => {
  const token = newInviteToken();
  const roomId = createId();
  const expiresAt = expiresAtOf(now);
  const [host] = await db.select({ name: users.name }).from(users).where(eq(users.id, hostUserId));
  await db.insert(verJuntosRooms).values({ id: roomId, hostUserId, tokenHash: hashInviteToken(token), token, capacity: GROUP_MAX, expiresAt, createdAt: now });
  const memberId = createId();
  await db.insert(verJuntosMembers).values({ id: memberId, roomId, voter: memberId, userId: hostUserId, name: cleanName(host?.name) || "Anfitrión", joinedAt: now });
  await buildDeck(roomId).catch(() => undefined);
  return { roomId, token, path: inviteLinkPath(token), expiresAt };
};

const findMember = async (roomId: string, who: { userId?: string | null; guestKey?: string | null }) => {
  const rows = await db.select().from(verJuntosMembers).where(eq(verJuntosMembers.roomId, roomId));
  return rows.find((m) => (who.userId && m.userId === who.userId) || (who.guestKey && m.guestKey === who.guestKey)) ?? null;
};

/** Who this person is in the room (account or cookie key); null when they are not in it. */
export const loadGroupMember = (roomId: string, who: { userId?: string | null; guestKey?: string | null }) => findMember(roomId, who);

/**
 * Take a seat with the shared link. Someone already in goes back in; the seventh person is told the
 * room is full. Someone without an account must give a name.
 */
export const joinGroupRoom = async (
  token: string,
  who: GroupJoiner,
  now = new Date(),
): Promise<{ ok: true; roomId: string } | { ok: false; reason: GroupJoinFailure }> => {
  const invite = await readInvite(token, now);
  const room = invite.room;
  if (!room || invite.state === "no-existe") return { ok: false, reason: "no-existe" };
  if (isExpired(room.expiresAt, now)) return { ok: false, reason: "caducado" };
  if (!who.userId && !who.guestKey) return { ok: false, reason: "no-existe" };
  const already = await findMember(room.id, who);
  if (already) return { ok: true, roomId: room.id };

  let name = cleanName(who.name);
  if (who.userId) {
    const [u] = await db.select({ name: users.name }).from(users).where(eq(users.id, who.userId));
    name = cleanName(u?.name) || name;
  }
  if (!name) return { ok: false, reason: "falta-nombre" };

  const id = createId();
  // One statement takes the seat only while one is free; the check after it settles two people racing for the last one.
  await db.execute(sql`
    INSERT INTO "VerJuntosMember" ("id", "roomId", "voter", "userId", "guestKey", "name", "joinedAt")
    SELECT ${id}, ${room.id}, ${id}, ${who.userId ?? null}, ${who.userId ? null : (who.guestKey ?? null)}, ${name}, ${now.toISOString()}::timestamp
    WHERE (SELECT count(*) FROM "VerJuntosMember" WHERE "roomId" = ${room.id}) < ${Math.min(room.capacity, GROUP_MAX)}
  `);
  const seats = await db
    .select({ id: verJuntosMembers.id })
    .from(verJuntosMembers)
    .where(eq(verJuntosMembers.roomId, room.id))
    .orderBy(asc(verJuntosMembers.joinedAt), asc(verJuntosMembers.id));
  const place = seats.findIndex((s) => s.id === id);
  if (place === -1) return { ok: false, reason: "llena" };
  if (isRoomFull(place, room.capacity)) {
    await db.delete(verJuntosMembers).where(eq(verJuntosMembers.id, id));
    return { ok: false, reason: "llena" };
  }
  // A room made while the catalog was thin gets its cards now; one that has them is left alone.
  await buildDeck(room.id).catch(() => undefined);
  return { ok: true, roomId: room.id };
};

export type GroupFace = { id: string; name: string; initial: string; answered: number; total: number; me: boolean };
export type GroupRoomView = {
  roomId: string;
  capacity: number;
  total: number;
  faces: GroupFace[];
  link: string | null;
  full: boolean;
};

export const initialOf = (name: string) => (name.trim().charAt(0) || "?").toLocaleUpperCase("es");

/** The room screen of a group: every person with their count of answered cards. Never a vote. */
export const loadGroupRoom = async (roomId: string, viewerMemberId: string | null): Promise<GroupRoomView | null> => {
  const room = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, roomId) });
  if (!room || room.capacity <= 2) return null;
  const [members, cards] = await Promise.all([
    db.select().from(verJuntosMembers).where(eq(verJuntosMembers.roomId, roomId)).orderBy(asc(verJuntosMembers.joinedAt), asc(verJuntosMembers.id)),
    db.select({ id: verJuntosCards.id }).from(verJuntosCards).where(and(eq(verJuntosCards.roomId, roomId), eq(verJuntosCards.round, room.round))),
  ]);
  const answered = new Map<string, number>();
  if (cards.length && members.length) {
    const rows = await db
      .select({ voter: verJuntosVotes.voter, n: count() })
      .from(verJuntosVotes)
      .where(and(inArray(verJuntosVotes.cardId, cards.map((c) => c.id)), inArray(verJuntosVotes.voter, members.map((m) => m.voter))))
      .groupBy(verJuntosVotes.voter);
    for (const r of rows) answered.set(r.voter, Number(r.n));
  }
  const faces = members.map((m) => ({
    id: m.id,
    name: m.name,
    initial: initialOf(m.name),
    answered: Math.min(answered.get(m.voter) ?? 0, cards.length),
    total: cards.length,
    me: m.id === viewerMemberId,
  }));
  const isHost = viewerMemberId != null && members.find((m) => m.id === viewerMemberId)?.userId === room.hostUserId;
  return {
    roomId,
    capacity: Math.min(room.capacity, GROUP_MAX),
    total: cards.length,
    faces,
    link: isHost && room.token ? inviteLinkPath(room.token) : null,
    full: isRoomFull(members.length, room.capacity),
  };
};
