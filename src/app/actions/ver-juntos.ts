"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { db, verJuntosRooms } from "@/db";
import { getLiveSessionUser, requireUserId } from "@/lib/session";
import { newGuestKey } from "@/lib/ver-juntos/invite";
import { GUEST_COOKIE, ROOM_TTL_HOURS, roomScreenPath, VER_JUNTOS_PATH, voterOf, type Voter } from "@/lib/ver-juntos/core";
import { notifyAfterYes } from "@/lib/ver-juntos/notify";
import { createGroupRoom, joinGroupRoom } from "@/lib/ver-juntos/group-store";
import { createRoom, joinRoom } from "@/lib/ver-juntos/rooms-store";
import { startNextRound } from "@/lib/ver-juntos/round-store";
import { castVote, undoLastVote } from "@/lib/ver-juntos/votes";

/** Who is voting in this room: the account or the guest cookie; never anyone else. */
export const resolveRoomVoter = async (roomId: string): Promise<Voter | null> => {
  const room = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, roomId) });
  if (!room || room.expiresAt.getTime() <= Date.now()) return null;
  const user = await getLiveSessionUser();
  const guestKey = (await cookies()).get(GUEST_COOKIE)?.value ?? null;
  return voterOf(room, { userId: user?.id ?? null, guestKey });
};

/** FIL-I68-4 · one yes/no on a card of the room's deck. */
export const voteCard = async (roomId: string, cardId: string, yes: boolean): Promise<{ ok: boolean }> => {
  const voter = await resolveRoomVoter(roomId);
  if (!voter) return { ok: false };
  const card = await db.query.verJuntosCards.findFirst({ where: (c, { eq: is }) => is(c.id, cardId) });
  if (!card || card.roomId !== roomId) return { ok: false };
  await castVote(cardId, voter, yes);
  // The second yes on a card tells the other person that something matched (no title).
  if (yes) after(() => notifyAfterYes(roomId, cardId, voter));
  return { ok: true };
};

/** FIL-I68-4 · take back the latest vote; returns the card to show again. */
export const undoVote = async (roomId: string): Promise<{ cardId: string | null }> => {
  const voter = await resolveRoomVoter(roomId);
  if (!voter) return { cardId: null };
  return { cardId: await undoLastVote(roomId, voter) };
};

/** FIL-I68-6 · open another round of 20 new cards once the result is in; either person may press it. */
export const otraRonda = async (roomId: string): Promise<{ ok: boolean; started: boolean }> => {
  const voter = await resolveRoomVoter(roomId);
  if (!voter) return { ok: false, started: false };
  const { started } = await startNextRound(roomId);
  return { ok: true, started };
};

/** FIL-I68-2 · «Crear sala»: returns the link and the room; FIL-IDEA46 keeps the link for the room screen. */
export const createRoomAction = async (): Promise<{ roomId: string; path: string; roomPath: string; expiresAt: string }> => {
  const userId = await requireUserId();
  // FIL-I83-1 · the 24 cards are ready from the start.
  const made = await createRoom(userId);
  return { roomId: made.roomId, path: made.path, roomPath: roomScreenPath(made.roomId), expiresAt: made.expiresAt.toISOString() };
};

/** «Empezar»: whoever opened the link, with or without an account, takes the one place. */
export const joinRoomAction = async (token: string) => {
  const user = await getLiveSessionUser();
  const jar = await cookies();
  const guestKey = user ? null : (jar.get(GUEST_COOKIE)?.value ?? newGuestKey());
  // FIL-I83-1 · joining redoes the cards with the taste of both, unless the host already voted.
  const result = await joinRoom(token, { userId: user?.id, guestKey });
  if (!result.ok) {
    redirect(`/unirse-sala/${token}`);
  }
  if (guestKey) {
    jar.set(GUEST_COOKIE, guestKey, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ROOM_TTL_HOURS * 3600 * 2,
    });
  }
  redirect(`${VER_JUNTOS_PATH}/deslizar?sala=${result.roomId}`);
};

/** FIL-I94-2 · «Sala para grupo»: one link for up to 6 people; the room screen is the shared wait. */
export const createGroupRoomAction = async (): Promise<{ roomId: string; path: string; roomPath: string; expiresAt: string }> => {
  const userId = await requireUserId();
  const made = await createGroupRoom(userId);
  return { roomId: made.roomId, path: made.path, roomPath: `${VER_JUNTOS_PATH}/espera?sala=${made.roomId}`, expiresAt: made.expiresAt.toISOString() };
};

/** FIL-I94-2 · «Entrar» to a group room: an account sits by itself, anyone else gives a name. */
export const joinGroupRoomAction = async (token: string, formData: FormData) => {
  const user = await getLiveSessionUser();
  const jar = await cookies();
  const guestKey = user ? null : (jar.get(GUEST_COOKIE)?.value ?? newGuestKey());
  const result = await joinGroupRoom(token, { userId: user?.id, guestKey, name: String(formData.get("nombre") ?? "") });
  if (!result.ok) redirect(`/unirse-sala/${token}${result.reason === "falta-nombre" ? "?nombre=falta" : ""}`);
  if (guestKey) {
    jar.set(GUEST_COOKIE, guestKey, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ROOM_TTL_HOURS * 3600 * 2,
    });
  }
  redirect(`${VER_JUNTOS_PATH}/espera?sala=${result.roomId}`);
};
