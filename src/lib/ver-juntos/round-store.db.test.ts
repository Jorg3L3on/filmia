import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, it } from "node:test";
import { eq } from "drizzle-orm";
import { catalog, db, verJuntosCards, verJuntosRooms } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { seeder } from "@/lib/test-support/seed";
import { buildDeck } from "@/lib/ver-juntos/deck-store";
import { startNextRound } from "@/lib/ver-juntos/round-store";
import { castVote } from "@/lib/ver-juntos/votes";

const seed = seeder("fil-i68-6");
const roomId = "fil-i68-6-room";

/**
 * A platform no other database suite uses: decks here hold only this suite's titles, and other
 * suites running at the same time never draw these (each suite deletes its titles when it ends,
 * which would take the cards away from a deck that borrowed them). FIL-87.
 */
const ONLY_HERE = "CLARO" as const;

describeWithDb("Ver juntos · another round (FIL-I68-6)", () => {
  after(async () => {
    await db.delete(verJuntosRooms).where(eq(verJuntosRooms.id, roomId));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("opens 20 new cards only after the result, once, never repeating a card", async () => {
    const host = await seed.user("Host", [ONLY_HERE]);
    const guest = await seed.user("Guest", [ONLY_HERE]);
    for (let i = 0; i < 50; i += 1) {
      const film = await seed.film({ name: `fil-i68-6 peli ${i}`, platforms: [ONLY_HERE] });
      await db.update(catalog).set({ imdbVotes: 5_000_000 }).where(eq(catalog.id, film.catalogId));
    }
    await db.insert(verJuntosRooms).values({
      id: roomId,
      hostUserId: host,
      guestUserId: guest,
      joinedAt: new Date(),
      tokenHash: "fil-i68-6-hash",
      expiresAt: new Date(Date.now() + 3_600_000),
    });
    const first = await buildDeck(roomId, 1);
    assert.ok(first.length > 0);

    // Round still open: nothing happens.
    assert.deepEqual(await startNextRound(roomId), { started: false, round: 1 });

    for (const card of first) {
      await castVote(card.id, "host", false);
      await castVote(card.id, "guest", false);
    }
    const [one, two] = await Promise.all([startNextRound(roomId), startNextRound(roomId)]);
    assert.equal([one, two].filter((r) => r.started).length, 1, "one press counts");
    const [room] = await db.select().from(verJuntosRooms).where(eq(verJuntosRooms.id, roomId));
    assert.equal(room.round, 2);
    const second = await db.select().from(verJuntosCards).where(eq(verJuntosCards.roomId, roomId));
    const round2 = second.filter((c) => c.round === 2);
    assert.ok(round2.length > 0 && round2.length <= 20);
    const earlier = new Set(first.map((c) => c.catalogId));
    assert.ok(round2.every((c) => !earlier.has(c.catalogId)), "no card repeats");
    // Round 2 has no result yet, so a further press does nothing.
    assert.deepEqual(await startNextRound(roomId), { started: false, round: 2 });
  });
});
