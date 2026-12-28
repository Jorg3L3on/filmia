"use server";

import { cookies } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { getLiveSessionUser, requireUserId } from "@/lib/session";
import { newGuestKey } from "@/lib/ver-juntos/invite";
import { GUEST_COOKIE, ROOM_TTL_HOURS, roomScreenPath, VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";
import { notifyAfterYes } from "@/lib/ver-juntos/notify";
import { closeRoom } from "@/lib/ver-juntos/close-store";
import { createGroupRoom, joinGroupRoom } from "@/lib/ver-juntos/group-store";
import { createRoom, joinRoom } from "@/lib/ver-juntos/rooms-store";
import { startNextRound } from "@/lib/ver-juntos/round-store";
import { loadSeat } from "@/lib/ver-juntos/seat";
import { castVote, undoLastVote } from "@/lib/ver-juntos/votes";

/** Why a vote was not saved: the person is out of the room, or the card is no longer in play. */
export type VoteAnswer = { ok: true; moved?: true } | { ok: false; reason: "sala" | "tarjeta" };

/** The card, only while it is in the round the room is on. */
const cardInPlay = async (roomId: string, round: number, cardId: string) => {
  const card = await db.query.verJuntosCards.findFirst({ where: (c, { eq: is }) => is(c.id, cardId) });
  return card?.roomId === roomId && card.round === round;
};

/** The card of the same title in the round being played: the cards were redone when the other person came in. */
const sameTitleInPlay = async (roomId: string, round: number, catalogId: string) =>
  (await db.query.verJuntosCards.findFirst({
    where: (c, { and, eq: is }) => and(is(c.roomId, roomId), is(c.round, round), is(c.catalogId, catalogId)),
  }))?.id ?? null;

/**
 * FIL-I68-4 · one yes/no on a card of the room's deck. FIL-141: also in a group, and never on an earlier
 * round. If the cards were redone meanwhile, the answer goes to the same title (`moved`) when it is still there.
 */
export const voteCard = async (roomId: string, cardId: string, yes: boolean, catalogId?: string): Promise<VoteAnswer> => {
  const seat = await loadSeat(roomId);
  if (!seat) return { ok: false, reason: "sala" };
  const save = async (id: string) => {
    if (!(await cardInPlay(roomId, seat.round, id))) return false;
    try {
      await castVote(id, seat.voter, yes === true);
      return true;
    } catch (error) {
      // The other person came in and the cards were redone between the two queries.
      if (!(await cardInPlay(roomId, seat.round, id))) return false;
      throw error;
    }
  };
  let saved = cardId;
  if (!(await save(cardId))) {
    const again = typeof catalogId === "string" ? await sameTitleInPlay(roomId, seat.round, catalogId) : null;
    if (!again || !(await save(again))) return { ok: false, reason: "tarjeta" };
    saved = again;
  }
  // The second yes on a card tells the other person that something matched (no title).
  if (yes && !seat.group) {
    const { voter } = seat;
    after(() => notifyAfterYes(roomId, saved, voter));
  }
  return saved === cardId ? { ok: true } : { ok: true, moved: true };
};

/** FIL-I68-4 · take back the vote on `cardId`; returns the card to show again. */
export const undoVote = async (roomId: string, cardId: string): Promise<{ cardId: string | null }> => {
  const seat = await loadSeat(roomId);
  if (!seat) return { cardId: null };
  return { cardId: await undoLastVote(roomId, seat.voter, cardId) };
};

/**
 * FIL-I68-6 · open another round of 20 new cards once the result is in; either person may press it.
 * `round` is the one the room is on now: when it is still the one on the screen there were no new titles left.
 */
export const otraRonda = async (roomId: string): Promise<{ ok: boolean; started: boolean; round: number }> => {
  const seat = await loadSeat(roomId);
  if (!seat || seat.group) return { ok: false, started: false, round: 0 };
  const { started, round } = await startNextRound(roomId);
  return { ok: true, started, round };
};

/** FIL-141 · «Cerrar sala»: only whoever opened it. On success it leaves for «Ver juntos». */
export const closeRoomAction = async (roomId: string): Promise<{ ok: false }> => {
  const userId = await requireUserId();
  if (!(await closeRoom(roomId, userId))) return { ok: false };
  refreshAfterSave();
  redirect(VER_JUNTOS_PATH);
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
