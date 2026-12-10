import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, it } from "node:test";
import { and, eq } from "drizzle-orm";
import { db, pickEvents, pushSubscriptions, verJuntosCards, verJuntosRooms } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { seeder } from "@/lib/test-support/seed";
import { notifyAfterYes, VER_JUNTOS_PUSH_KIND } from "@/lib/ver-juntos/notify";
import { castVote } from "@/lib/ver-juntos/votes";

const seed = seeder("fil-i68-5n");
const roomId = "fil-i68-5n-room";

describeWithDb("Ver juntos push (FIL-I68-5)", () => {
  after(async () => {
    await db.delete(verJuntosRooms).where(eq(verJuntosRooms.id, roomId));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("pushes the other person once, on the second yes of a card, without the title", async () => {
    const host = await seed.user("Host");
    const guest = await seed.user("Guest");
    const film = await seed.film({ name: "Secreta", year: 2020 });
    await db.insert(verJuntosRooms).values({ id: roomId, hostUserId: host, guestUserId: guest, joinedAt: new Date(), tokenHash: "fil-i68-5n-hash", expiresAt: new Date(Date.now() + 3_600_000) });
    await db.insert(verJuntosCards).values([
      { id: "fil-i68-5n-card-1", roomId, catalogId: film.catalogId, position: 1, source: "ambos" },
      { id: "fil-i68-5n-card-2", roomId, catalogId: film.catalogId, position: 2, source: "ambos" },
    ]);
    await db.insert(pushSubscriptions).values({ id: "fil-i68-5n-sub", userId: host, endpoint: "https://push.test/fil-i68-5n", p256dh: "k", auth: "a" });
    const sent: string[] = [];
    const fakeSend = async (_sub: unknown, payload: { body: string; url: string }) => {
      sent.push(payload.body + payload.url);
      return "sent" as const;
    };

    // The host said yes first; nothing to tell yet when the first yes is saved.
    await castVote("fil-i68-5n-card-1", "host", true);
    assert.equal(await notifyAfterYes(roomId, "fil-i68-5n-card-1", "host", fakeSend), "skipped");
    // The guest says yes on the same card: the host is told.
    await castVote("fil-i68-5n-card-1", "guest", true);
    assert.equal(await notifyAfterYes(roomId, "fil-i68-5n-card-1", "guest", fakeSend), "sent");
    assert.equal(sent.length, 1);
    assert.ok(!sent[0].includes("Secreta"));
    // A second match in the same round does not push again.
    await castVote("fil-i68-5n-card-2", "host", true);
    await castVote("fil-i68-5n-card-2", "guest", true);
    assert.equal(await notifyAfterYes(roomId, "fil-i68-5n-card-2", "guest", fakeSend), "skipped");
    assert.equal(sent.length, 1);
    const events = await db.select().from(pickEvents).where(and(eq(pickEvents.userId, host), eq(pickEvents.kind, VER_JUNTOS_PUSH_KIND)));
    assert.equal(events.length, 1);
  });

  it("a push that reaches nobody gives the claim back, and a person without devices gets none", async () => {
    await db.delete(pickEvents).where(eq(pickEvents.kind, VER_JUNTOS_PUSH_KIND));
    const failing = async () => "failed" as const;
    assert.equal(await notifyAfterYes(roomId, "fil-i68-5n-card-1", "guest", failing), "failed");
    assert.equal((await db.select().from(pickEvents).where(eq(pickEvents.kind, VER_JUNTOS_PUSH_KIND))).length, 0);
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, "fil-i68-5n-sub"));
    assert.equal(await notifyAfterYes(roomId, "fil-i68-5n-card-1", "guest", failing), "skipped");
  });
});
