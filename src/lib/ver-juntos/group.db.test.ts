import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, it } from "node:test";
import { eq, inArray, like, sql } from "drizzle-orm";
import { db, verJuntosCards, verJuntosMembers, verJuntosRooms, verJuntosVotes } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { seeder } from "@/lib/test-support/seed";
import { GROUP_MAX } from "@/lib/ver-juntos/group";
import { loadDeckFor, castVote } from "@/lib/ver-juntos/votes";

/** FIL-I94-1: a room holds up to 6 people with the votes of each; rooms of two keep working. */
const seed = seeder("fil-i94-1");
const pairRoom = "fil-i94-1-pair";
const groupRoom = "fil-i94-1-group";

describeWithDb("Ver juntos group rooms (FIL-I94-1)", () => {
  after(async () => {
    await db.delete(verJuntosRooms).where(inArray(verJuntosRooms.id, [pairRoom, groupRoom]));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("a group room saves six people and the votes of each", async () => {
    const host = await seed.user("Host");
    const film = await seed.film({ name: "Uno", year: 2020 });
    await db.insert(verJuntosRooms).values({ id: groupRoom, hostUserId: host, tokenHash: "fil-i94-1-group-hash", capacity: GROUP_MAX, expiresAt: new Date(Date.now() + 3_600_000) });
    await db.insert(verJuntosCards).values({ id: "fil-i94-1-group-card", roomId: groupRoom, catalogId: film.catalogId, position: 1, source: "ambos" });
    const voters = Array.from({ length: GROUP_MAX }, (_, i) => `fil-i94-1-m${i + 1}`);
    await db.insert(verJuntosMembers).values(voters.map((voter, i) => ({ id: voter, roomId: groupRoom, voter, guestKey: `key-${i}`, name: `Persona ${i + 1}` })));
    await db.insert(verJuntosVotes).values(voters.map((voter, i) => ({ cardId: "fil-i94-1-group-card", voter, yes: i % 2 === 0 })));

    const members = await db.select().from(verJuntosMembers).where(eq(verJuntosMembers.roomId, groupRoom));
    assert.equal(members.length, GROUP_MAX);
    const votes = await db.select().from(verJuntosVotes).where(eq(verJuntosVotes.cardId, "fil-i94-1-group-card"));
    assert.deepEqual(votes.map((v) => [v.voter, v.yes]).sort(), voters.map((v, i) => [v, i % 2 === 0]).sort());
    // the same person can not sit twice in a room
    await assert.rejects(() => db.insert(verJuntosMembers).values({ id: "fil-i94-1-dup", roomId: groupRoom, voter: voters[0], name: "Repetida" }));
  });

  it("a room of two made before groups backfills to host and guest and votes the same", async () => {
    const host = await seed.user("Anfitrión");
    const guest = await seed.user("Invitada");
    const film = await seed.film({ name: "Dos", year: 2021 });
    await db.insert(verJuntosRooms).values({ id: pairRoom, hostUserId: host, guestUserId: guest, tokenHash: "fil-i94-1-pair-hash", joinedAt: new Date(), expiresAt: new Date(Date.now() + 3_600_000) });
    await db.insert(verJuntosCards).values({ id: "fil-i94-1-pair-card", roomId: pairRoom, catalogId: film.catalogId, position: 1, source: "ambos" });
    await castVote("fil-i94-1-pair-card", "host", true);
    await castVote("fil-i94-1-pair-card", "guest", false);

    const [room] = await db.select().from(verJuntosRooms).where(eq(verJuntosRooms.id, pairRoom));
    assert.equal(room.capacity, 2, "a room made before groups holds two");

    // run the migration's own backfill statements, restricted to this room
    const migration = readFileSync("drizzle/0055_sala_grupo.sql", "utf8");
    const inserts = migration.split("--> statement-breakpoint").map((s) => s.trim()).filter((s) => s.startsWith("INSERT INTO"));
    assert.equal(inserts.length, 2);
    for (const statement of inserts) {
      const only = statement.replace(/;$/, "").replace(/FROM "VerJuntosRoom"( WHERE "joinedAt" IS NOT NULL)?$/, (_m, w) => `FROM "VerJuntosRoom" WHERE "id" = '${pairRoom}'${w ? ' AND "joinedAt" IS NOT NULL' : ""}`);
      await db.execute(sql.raw(only));
    }
    const members = await db.select().from(verJuntosMembers).where(like(verJuntosMembers.roomId, pairRoom));
    assert.deepEqual(members.map((m) => [m.voter, m.userId]).sort(), [["guest", guest], ["host", host]]);

    // the votes did not move: each side still sees only its own progress
    // index is null once a person answered every card
    assert.equal((await loadDeckFor(pairRoom, "host")).index, null);
    assert.equal((await loadDeckFor(pairRoom, "guest")).index, null);
    const votes = await db.select().from(verJuntosVotes).where(eq(verJuntosVotes.cardId, "fil-i94-1-pair-card"));
    assert.deepEqual(votes.map((v) => [v.voter, v.yes]).sort(), [["guest", false], ["host", true]]);
  });
});
