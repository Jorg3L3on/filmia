import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { catalog, db, verJuntosCards, verJuntosRooms } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { seeder } from "@/lib/test-support/seed";
import { DECK_SIZE } from "@/lib/ver-juntos/core";
import { inviteLinkPath, newGuestKey } from "@/lib/ver-juntos/invite";
import { createRoom, joinRoom, loadRoomLink } from "@/lib/ver-juntos/rooms-store";
import { castVote, loadDeckFor } from "@/lib/ver-juntos/votes";

const seed = seeder("fil-i83-1");

/**
 * A platform no other database suite uses: decks here hold only this suite's titles, and other
 * suites running at the same time never draw these (each suite deletes its titles when it ends,
 * which would take the cards away from a deck that borrowed them). FIL-87.
 */
const ONLY_HERE = "VIX" as const;

describeWithDb("Ver juntos · the cards are ready and every room keeps its link (FIL-I83-1)", () => {
  const roomIds: string[] = [];
  let host = "";
  let guest = "";

  const made = async () => {
    const room = await createRoom(host);
    roomIds.push(room.roomId);
    return room;
  };
  const round1 = (roomId: string) =>
    db.select({ id: verJuntosCards.id }).from(verJuntosCards).where(and(eq(verJuntosCards.roomId, roomId), eq(verJuntosCards.round, 1)));

  before(async () => {
    host = await seed.user("Normal", [ONLY_HERE]);
    guest = await seed.user("Pareja", [ONLY_HERE]);
    for (let i = 0; i < 40; i += 1) {
      const film = await seed.film({ name: `fil-i83-1 película ${i}`, platforms: [ONLY_HERE] });
      await db.update(catalog).set({ imdbVotes: 5_000_000 }).where(eq(catalog.id, film.catalogId));
    }
  });

  after(async () => {
    if (roomIds.length) await db.delete(verJuntosRooms).where(inArray(verJuntosRooms.id, roomIds));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("creating a room leaves its 24 cards ready before anyone joins", async () => {
    const room = await made();
    assert.equal((await round1(room.roomId)).length, DECK_SIZE);
    assert.equal((await loadDeckFor(room.roomId, "host")).cards.length, DECK_SIZE);
  });

  it("keeps the room's link and reads it back", async () => {
    const room = await made();
    assert.equal(await loadRoomLink(room.roomId), inviteLinkPath(room.token));
    assert.equal(room.path, inviteLinkPath(room.token));
    assert.equal(await loadRoomLink("fil-i83-1-no-existe"), null);
  });

  it("«Empezar» without an account lands the guest on 24 cards", async () => {
    const room = await made();
    const joined = await joinRoom(room.token, { guestKey: newGuestKey() });
    assert.deepEqual(joined, { ok: true, roomId: room.roomId });
    assert.equal((await loadDeckFor(room.roomId, "guest")).cards.length, DECK_SIZE);
  });

  it("«Empezar» with an account lands the guest on 24 cards", async () => {
    const room = await made();
    const joined = await joinRoom(room.token, { userId: guest });
    assert.equal(joined.ok, true);
    assert.equal((await loadDeckFor(room.roomId, "guest")).cards.length, DECK_SIZE);
  });

  it("keeps the host's votes when the guest joins after the host voted", async () => {
    const room = await made();
    const before = await loadDeckFor(room.roomId, "host");
    await castVote(before.cards[0].id, "host", true);
    await castVote(before.cards[1].id, "host", false);
    await joinRoom(room.token, { userId: guest });
    const hostAfter = await loadDeckFor(room.roomId, "host");
    assert.deepEqual(hostAfter.cards.map((card) => card.id), before.cards.map((card) => card.id));
    assert.equal(hostAfter.voted.length, 2);
    assert.deepEqual((await loadDeckFor(room.roomId, "guest")).cards.map((card) => card.id), before.cards.map((card) => card.id));
  });
});
