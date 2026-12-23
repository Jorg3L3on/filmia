import "@/lib/test-support/node-async-local-storage";

import assert from "node:assert/strict";
import { after, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { db, verJuntosCards, verJuntosRooms, verJuntosVotes } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";
import { createGroupRoom, joinGroupRoom, loadGroupMember, loadGroupRoom } from "@/lib/ver-juntos/group-store";

/** FIL-I94-2 · one link for up to 6 people, «Sala llena» for the seventh, counts and never answers. */
describeWithDb("Ver juntos group link (FIL-I94-2)", () => {
  const seed = seeder("fil-i94-2");
  const roomIds: string[] = [];
  after(async () => {
    if (roomIds.length) await db.delete(verJuntosRooms).where(inArray(verJuntosRooms.id, roomIds));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("six people enter with one link, the seventh finds it full", async () => {
    const host = await seed.user("Anfitriona");
    const friend = await seed.user("Amigo");
    const made = await createGroupRoom(host);
    roomIds.push(made.roomId);
    assert.deepEqual(await joinGroupRoom(made.token, { userId: friend }), { ok: true, roomId: made.roomId });
    for (let i = 1; i <= 4; i++) {
      assert.equal((await joinGroupRoom(made.token, { guestKey: `fil-i94-2-key-${i}`, name: `Invitado ${i}` })).ok, true);
    }
    const seventh = await joinGroupRoom(made.token, { guestKey: "fil-i94-2-key-7", name: "Séptima" });
    assert.deepEqual(seventh, { ok: false, reason: "llena" });
    // someone already in is let back in even when the room is full, without taking a second seat
    assert.equal((await joinGroupRoom(made.token, { guestKey: "fil-i94-2-key-1" })).ok, true);
    const view = await loadGroupRoom(made.roomId, null);
    assert.equal(view?.faces.length, 6);
    assert.equal(view?.full, true);
  });

  it("someone without an account must give a name", async () => {
    const host = await seed.user("Anfitrión2");
    const made = await createGroupRoom(host);
    roomIds.push(made.roomId);
    assert.deepEqual(await joinGroupRoom(made.token, { guestKey: "fil-i94-2-sin-nombre" }), { ok: false, reason: "falta-nombre" });
    assert.equal((await joinGroupRoom(made.token, { guestKey: "fil-i94-2-sin-nombre", name: "  Luz   María " })).ok, true);
    assert.equal((await loadGroupMember(made.roomId, { guestKey: "fil-i94-2-sin-nombre" }))?.name, "Luz María");
  });

  it("an expired link says so", async () => {
    const host = await seed.user("Anfitrión3");
    const made = await createGroupRoom(host, new Date("2020-01-01T00:00:00Z"));
    roomIds.push(made.roomId);
    assert.deepEqual(await joinGroupRoom(made.token, { guestKey: "fil-i94-2-tarde", name: "Tarde" }), { ok: false, reason: "caducado" });
  });

  it("the room shows how many cards each has answered and nothing else", async () => {
    const host = await seed.user("Anfitrión4");
    const film = await seed.film({ name: "Cuatro", year: 2022 });
    const made = await createGroupRoom(host);
    roomIds.push(made.roomId);
    await db.delete(verJuntosCards).where(eq(verJuntosCards.roomId, made.roomId));
    await db.insert(verJuntosCards).values([1, 2].map((n) => ({ id: `fil-i94-2-card-${n}`, roomId: made.roomId, catalogId: film.catalogId, position: n, source: "ambos" as const })));
    const me = await loadGroupMember(made.roomId, { userId: host });
    await db.insert(verJuntosVotes).values([
      { cardId: "fil-i94-2-card-1", voter: me!.voter, yes: true },
      { cardId: "fil-i94-2-card-2", voter: me!.voter, yes: false },
    ]);
    const view = await loadGroupRoom(made.roomId, me!.id);
    assert.deepEqual(view?.faces.map((f) => [f.answered, f.total, f.me]), [[2, 2, true]]);
    assert.equal(JSON.stringify(view).includes('"yes"'), false);
    assert.ok(view?.link?.startsWith("/unirse-sala/"));
  });
});
