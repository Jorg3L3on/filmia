import { and, desc, eq, gt, inArray, or } from "drizzle-orm";
import { db, users, verJuntosMembers, verJuntosRooms } from "@/db";
import { GUEST_NAME, type OpenRoom, type RoomProgress, type RoomState, type Voter } from "@/lib/ver-juntos/core";
import { buildDeck, rebuildDeckOnJoin } from "@/lib/ver-juntos/deck-store";
import { MIN_FINISHED_FOR_RESULT } from "@/lib/ver-juntos/group";
import { loadGroupRoom, type GroupFace } from "@/lib/ver-juntos/group-store";
import { createRoomInvite, inviteLinkPath, joinRoomByToken, type Joiner } from "@/lib/ver-juntos/invite";
import { loadRoomStatus } from "@/lib/ver-juntos/match-store";

/**
 * FIL-I83-1 · «Crear sala»: the room and its one-use link, with the 24 cards of round 1 already
 * stored from the host's taste, so whoever presses «Empezar» lands on cards. A thin catalog must not
 * block the room: the deck is retried when the guest joins.
 */
export const createRoom = async (hostUserId: string, now = new Date()) => {
  const made = await createRoomInvite(hostUserId, now);
  await buildDeck(made.roomId).catch(() => undefined);
  return made;
};

/**
 * FIL-I83-1 · «Empezar»: take the one place, then redo round 1 with the taste of both unless the
 * host already voted (their votes are kept).
 */
export const joinRoom = async (token: string, who: Joiner, now = new Date()) => {
  const result = await joinRoomByToken(token, who, now);
  if (result.ok) await rebuildDeckOnJoin(result.roomId).catch(() => undefined);
  return result;
};

/** FIL-I83-1 · the room's invite link, read back for its screen; null for rooms made before it was kept. */
export const loadRoomLink = async (roomId: string): Promise<string | null> => {
  const [room] = await db.select({ token: verJuntosRooms.token }).from(verJuntosRooms).where(eq(verJuntosRooms.id, roomId));
  return room?.token ? inviteLinkPath(room.token) : null;
};

/** How many open rooms «Tus salas» lists. */
export const OPEN_ROOMS_LIMIT = 10;

/** The step a group room is on for the person looking at it (FIL-141). */
export const groupStateOf = (faces: readonly Pick<GroupFace, "answered" | "total" | "me">[]): RoomState => {
  const done = (face: Pick<GroupFace, "answered" | "total">) => face.total > 0 && face.answered >= face.total;
  const mine = faces.find((face) => face.me);
  if (!mine || !done(mine)) return faces.length < 2 ? "esperando-invitado" : "votando";
  return faces.filter(done).length >= MIN_FINISHED_FOR_RESULT ? "resultado" : "esperando-al-otro";
};

const openGroupRoom = async (room: typeof verJuntosRooms.$inferSelect, userId: string): Promise<OpenRoom> => {
  const [member] = await db
    .select({ id: verJuntosMembers.id })
    .from(verJuntosMembers)
    .where(and(eq(verJuntosMembers.roomId, room.id), eq(verJuntosMembers.userId, userId)));
  const faces = (await loadGroupRoom(room.id, member?.id ?? null))?.faces ?? [];
  return {
    id: room.id,
    partner: null,
    group: faces.length,
    state: groupStateOf(faces),
    round: room.round,
    expiresAt: room.expiresAt.toISOString(),
  };
};

/** FIL-IDEA46 · the rooms of this account that have not expired, newest first, with the step each is on. FIL-141: also the groups they entered. */
export const loadOpenRooms = async (userId: string, now = new Date()): Promise<OpenRoom[]> => {
  const rows = await db
    .select()
    .from(verJuntosRooms)
    .where(
      and(
        or(
          eq(verJuntosRooms.hostUserId, userId),
          eq(verJuntosRooms.guestUserId, userId),
          inArray(verJuntosRooms.id, db.select({ id: verJuntosMembers.roomId }).from(verJuntosMembers).where(eq(verJuntosMembers.userId, userId))),
        ),
        gt(verJuntosRooms.expiresAt, now),
      ),
    )
    .orderBy(desc(verJuntosRooms.createdAt))
    .limit(OPEN_ROOMS_LIMIT);
  return Promise.all(
    rows.map(async (room) => {
      if (room.capacity > 2) return openGroupRoom(room, userId);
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
        group: null,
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
