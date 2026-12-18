import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { db, verJuntosCards, verJuntosRooms, verJuntosVotes } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { seeder } from "@/lib/test-support/seed";
import { castVote, loadDeckFor, undoLastVote } from "@/lib/ver-juntos/votes";

const seed = seeder("fil-i68-4");
const roomId = "fil-i68-4-room";

describeWithDb("Ver juntos votes (FIL-I68-4)", () => {
  after(async () => {
    await db.delete(verJuntosRooms).where(eq(verJuntosRooms.id, roomId));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("saves votes, resumes after a reload and undoes the last one", async () => {
    const host = await seed.user("Host");
    const films = [await seed.film({ name: "Uno", year: 2020 }), await seed.film({ name: "Dos", year: 2021 }), await seed.film({ name: "Tres", year: 2022 })];
    await db.insert(verJuntosRooms).values({ id: roomId, hostUserId: host, tokenHash: "fil-i68-4-hash", expiresAt: new Date(Date.now() + 3_600_000) });
    const ids = films.map((_, i) => `fil-i68-4-card-${i + 1}`);
    await db.insert(verJuntosCards).values(films.map((f, i) => ({ id: ids[i], roomId, catalogId: f.catalogId, position: i + 1, source: "ambos" })));

    assert.equal((await loadDeckFor(roomId, "host")).index, 0);
    await castVote(ids[0], "host", true);
    // createdAt has millisecond precision: two votes in the same millisecond tie on «last»
    await new Promise((r) => setTimeout(r, 5));
    await castVote(ids[1], "host", false);
    const after2 = await loadDeckFor(roomId, "host");
    assert.equal(after2.index, 2);
    assert.deepEqual(after2.cards.map((c) => c.title), ["Uno", "Dos", "Tres"]);
    // the other person's progress is separate
    assert.equal((await loadDeckFor(roomId, "guest")).index, 0);

    assert.equal(await undoLastVote(roomId, "host"), ids[1]);
    assert.equal((await loadDeckFor(roomId, "host")).index, 1);
    assert.equal(await undoLastVote(roomId, "guest"), null);

    await castVote(ids[0], "host", false); // change of mind replaces, never duplicates
    const rows = await db.select().from(verJuntosVotes).where(inArray(verJuntosVotes.cardId, ids));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].yes, false);
  });
});
