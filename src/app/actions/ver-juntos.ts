"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { db, verJuntosRooms } from "@/db";
import { getLiveSessionUser, requireUserId } from "@/lib/session";
import { createRoomInvite, joinRoomByToken, newGuestKey } from "@/lib/ver-juntos/invite";
import { GUEST_COOKIE, ROOM_TTL_HOURS, roomScreenPath, VER_JUNTOS_PATH, voterOf, type Voter } from "@/lib/ver-juntos/core";
import { buildDeck, rebuildDeckOnJoin } from "@/lib/ver-juntos/deck-store";
import { notifyAfterYes } from "@/lib/ver-juntos/notify";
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
  const made = await createRoomInvite(userId);
  // FIL-IDEA46 · the 24 cards are ready from the start; a thin catalog must not block the room.
  await buildDeck(made.roomId).catch(() => undefined);
  return { roomId: made.roomId, path: made.path, roomPath: roomScreenPath(made.roomId), expiresAt: made.expiresAt.toISOString() };
};

/** «Empezar»: whoever opened the link, with or without an account, takes the one place. */
export const joinRoomAction = async (token: string) => {
  const user = await getLiveSessionUser();
  const jar = await cookies();
  const guestKey = user ? null : (jar.get(GUEST_COOKIE)?.value ?? newGuestKey());
  const result = await joinRoomByToken(token, { userId: user?.id, guestKey });
  if (!result.ok) {
    redirect(`/unirse-sala/${token}`);
  }
  // FIL-IDEA46 · redo the cards with the taste of both, unless the host already voted.
  await rebuildDeckOnJoin(result.roomId).catch(() => undefined);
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
