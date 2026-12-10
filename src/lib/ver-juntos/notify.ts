import { createId } from "@paralleldrive/cuid2";
import { and, eq, inArray } from "drizzle-orm";
import { db, pickEvents, pushSubscriptions, verJuntosRooms, verJuntosVotes } from "@/db";
import { sendPush, type PushPayload, type PushSendOutcome } from "@/lib/push/web-push";
import { VER_JUNTOS_PATH, type Voter } from "@/lib/ver-juntos/core";

/**
 * FIL-I68-5 · the push of the room. It goes to the other person when a yes is saved on a card where
 * they already said yes («segundo sí»), once per round, and says nothing about which title: a
 * single vote is never shown. A person without an account or without «Avisos» gets nothing.
 */

export const VER_JUNTOS_PUSH_KIND = "ver_juntos_push";
export const pushLens = (roomId: string, round: number) => `${roomId}|${round}`;

export const matchPushPayload = (roomId: string): PushPayload => ({
  title: "Ver juntos",
  body: "Ya coinciden en algo. Termina de deslizar para ver qué.",
  url: `${VER_JUNTOS_PATH}/espera?sala=${roomId}`,
  tag: `ver-juntos-${roomId}`,
});

/** Call after a yes was saved by `voter` on `cardId`. Never throws: a failed push must not fail the vote. */
export const notifyAfterYes = async (
  roomId: string,
  cardId: string,
  voter: Voter,
  send: typeof sendPush = sendPush,
): Promise<PushSendOutcome | "skipped"> => {
  try {
    const other: Voter = voter === "host" ? "guest" : "host";
    const [theirs] = await db
      .select({ yes: verJuntosVotes.yes })
      .from(verJuntosVotes)
      .where(and(eq(verJuntosVotes.cardId, cardId), eq(verJuntosVotes.voter, other)));
    if (!theirs?.yes) return "skipped";
    const room = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, roomId) });
    const recipient = other === "host" ? room?.hostUserId : room?.guestUserId;
    if (!room || !recipient) return "skipped";
    const lens = pushLens(roomId, room.round);
    const sent = await db
      .select({ id: pickEvents.id })
      .from(pickEvents)
      .where(and(eq(pickEvents.userId, recipient), eq(pickEvents.kind, VER_JUNTOS_PUSH_KIND), eq(pickEvents.lens, lens)));
    if (sent.length > 0) return "skipped";
    const subscriptions = await db
      .select({ id: pushSubscriptions.id, endpoint: pushSubscriptions.endpoint, p256dh: pushSubscriptions.p256dh, auth: pushSubscriptions.auth })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, recipient));
    if (subscriptions.length === 0) return "skipped";
    // Claim first so two yes saved at once never send twice; a push that reached nobody gives it back.
    const eventId = createId();
    await db.insert(pickEvents).values({ id: eventId, userId: recipient, titleId: null, catalogId: null, kind: VER_JUNTOS_PUSH_KIND, lens });
    const outcomes: PushSendOutcome[] = [];
    const goneIds: string[] = [];
    for (const subscription of subscriptions) {
      const outcome = await send(subscription, matchPushPayload(roomId));
      outcomes.push(outcome);
      if (outcome === "gone") goneIds.push(subscription.id);
    }
    if (goneIds.length > 0) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, goneIds));
    if (outcomes.includes("sent")) return "sent";
    await db.delete(pickEvents).where(eq(pickEvents.id, eventId));
    return outcomes.includes("failed") ? "failed" : "gone";
  } catch {
    return "failed";
  }
};
