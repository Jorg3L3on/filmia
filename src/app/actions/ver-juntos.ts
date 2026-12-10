"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { after } from "next/server";
import { db, verJuntosRooms } from "@/db";
import { getLiveSessionUser } from "@/lib/session";
import { GUEST_COOKIE, voterOf, type Voter } from "@/lib/ver-juntos/core";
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
