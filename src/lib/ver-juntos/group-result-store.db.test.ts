import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, it } from "node:test";
import { eq } from "drizzle-orm";
import { db, verJuntosCards, verJuntosMembers, verJuntosRooms, verJuntosVotes } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { seeder } from "@/lib/test-support/seed";
import { loadGroupResult } from "@/lib/ver-juntos/group-result-store";

const seed = seeder("fil-i94-3");
const roomId = "fil-i94-3-room";

describeWithDb("Ver juntos group result store (FIL-I94-3)", () => {
  after(async () => {
    await db.delete(verJuntosRooms).where(eq(verJuntosRooms.id, roomId));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("shows everyone and «Casi» to anyone once two finished, and marks the one who is late", async () => {
    const films = [await seed.film({ name: "Uno", year: 2020 }), await seed.film({ name: "Dos", year: 2021 })];
    await db.insert(verJuntosRooms).values({ id: roomId, tokenHash: "fil-i94-3-hash", capacity: 6, joinedAt: new Date(), expiresAt: new Date(Date.now() + 3_600_000) });
    const cardIds = films.map((_, i) => `fil-i94-3-card-${i + 1}`);
    await db.insert(verJuntosCards).values(films.map((f, i) => ({ id: cardIds[i], roomId, catalogId: f.catalogId, position: i + 1, source: "ambos" })));
    const people = ["a", "b", "c", "d"].map((k) => `fil-i94-3-${k}`);
    await db.insert(verJuntosMembers).values(people.map((voter) => ({ id: voter, roomId, voter, guestKey: `key-${voter}`, name: voter })));
    const yes: Record<string, boolean[]> = { [people[0]]: [true, true], [people[1]]: [true, true], [people[2]]: [true, false] };
    for (const [voter, answers] of Object.entries(yes)) await db.insert(verJuntosVotes).values(answers.map((y, i) => ({ cardId: cardIds[i], voter, yes: y })));

    const asLate = await loadGroupResult(roomId, { userId: null, guestKey: `key-${people[3]}` });
    assert.equal(asLate.state, "resultado");
    if (asLate.state !== "resultado") return;
    assert.equal(asLate.late, true);
    assert.deepEqual(asLate.everyone.map((m) => m.match.title), ["Uno"]);
    assert.deepEqual(asLate.casi.map((m) => [m.match.title, m.yes, m.of]), [["Dos", 2, 3]]);
    assert.equal((await loadGroupResult(roomId, { userId: null, guestKey: `key-${people[0]}` })).state === "resultado", true);
    assert.equal((await loadGroupResult(roomId, { userId: null, guestKey: "nadie" })).state, "sin-sala");
  });
});
