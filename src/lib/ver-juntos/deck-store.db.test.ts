import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { createId } from "@paralleldrive/cuid2";
import { eq, inArray } from "drizzle-orm";
import { catalog, db, verJuntosRooms } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { seeder } from "@/lib/test-support/seed";
import { buildDeck, rebuildDeckOnJoin } from "@/lib/ver-juntos/deck-store";
import { castVote } from "@/lib/ver-juntos/votes";

const seed = seeder("fil-i68-3");

describeWithDb("Ver juntos · fixed deck of 24 on a local database (FIL-I68-3)", () => {
  const roomIds: string[] = [];
  let host = "";
  let guest = "";
  let sharedQueue: string[] = [];
  let hostOnlyQueue = "";
  let seenByGuest = "";
  let seenByHost = "";
  const newOnBoth: string[] = [];
  let newOnHostOnly = "";

  const room = async (guestUserId: string | null, round = 1) => {
    const id = createId();
    await db.insert(verJuntosRooms).values({
      id,
      hostUserId: host,
      guestUserId,
      guestKey: guestUserId ? null : "fil-i68-3-guest-key",
      tokenHash: `fil-i68-3-${id}`,
      round,
      joinedAt: new Date(),
      expiresAt: new Date(Date.now() + 48 * 3_600_000),
    });
    roomIds.push(id);
    return id;
  };

  before(async () => {
    host = await seed.user("Normal", ["NETFLIX", "MAX"]);
    guest = await seed.user("Pareja", ["NETFLIX", "DISNEY"]);
    const film = async (name: string, platforms: ("NETFLIX" | "MAX" | "DISNEY")[]) => {
      const created = await seed.film({ name, platforms });
      // Most-voted first in the shared catalog scan, so the pool finds them in any database.
      await db.update(catalog).set({ imdbVotes: 5_000_000 }).where(eq(catalog.id, created.catalogId));
      return created.catalogId;
    };
    sharedQueue = [await film("fil-i68-3 ambos 1", ["NETFLIX"]), await film("fil-i68-3 ambos 2", ["MAX"])];
    hostOnlyQueue = await film("fil-i68-3 solo ella", ["NETFLIX"]);
    seenByGuest = await film("fil-i68-3 vista por Pareja", ["NETFLIX"]);
    seenByHost = await film("fil-i68-3 vista por Normal", ["NETFLIX"]);
    newOnHostOnly = await film("fil-i68-3 solo MAX", ["MAX"]);
    for (let i = 0; i < 50; i += 1) newOnBoth.push(await film(`fil-i68-3 nueva ${i}`, ["NETFLIX"]));

    for (const id of sharedQueue) {
      await seed.queue(host, id);
      await seed.queue(guest, id);
    }
    await seed.queue(host, hostOnlyQueue);
    // Both want it, one of them already watched it: out.
    await seed.queue(host, seenByGuest);
    await seed.queue(guest, seenByGuest);
    await seed.title(guest, seenByGuest, { watchedAt: new Date("2026-01-01T12:00:00Z"), rating: 8 });
    await seed.title(host, seenByHost, { watchedAt: new Date("2026-01-02T12:00:00Z"), rating: 8 });
  });

  after(async () => {
    if (roomIds.length) await db.delete(verJuntosRooms).where(inArray(verJuntosRooms.id, roomIds));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("builds 24 cards: both Quiero ver first, then what is new on both platforms", async () => {
    const deck = await buildDeck(await room(guest));
    assert.equal(deck.length, 24);
    assert.deepEqual(deck.map((card) => card.position), Array.from({ length: 24 }, (_, i) => i + 1));
    const ambos = deck.filter((card) => card.source === "ambos").map((card) => card.catalogId);
    assert.deepEqual(new Set(ambos), new Set(sharedQueue));
    assert.deepEqual(deck.slice(0, ambos.length).map((card) => card.source), ambos.map(() => "ambos"));
    assert.ok(deck.slice(ambos.length).every((card) => card.source === "plataformas"));
    assert.ok(deck.every((card) => card.title && card.posterPath));
  });

  it("never shows a title either person watched, nor one only one of them can stream", async () => {
    const deck = await buildDeck(await room(guest));
    const all = new Set(deck.map((card) => card.catalogId));
    assert.equal(all.has(seenByGuest), false);
    assert.equal(all.has(seenByHost), false);
    assert.equal(all.has(newOnHostOnly), false);
  });

  it("gives the other person the very same cards in the same order, and stores them once", async () => {
    const roomId = await room(guest);
    const [first, second, third] = await Promise.all([buildDeck(roomId), buildDeck(roomId), buildDeck(roomId)]);
    assert.deepEqual(first.map((card) => card.id), second.map((card) => card.id));
    assert.deepEqual(first.map((card) => card.id), third.map((card) => card.id));
    assert.equal(first.length, 24);
    assert.deepEqual((await buildDeck(roomId)).map((card) => card.catalogId), first.map((card) => card.catalogId));
  });

  it("fills a deck even when the guest has no account", async () => {
    const deck = await buildDeck(await room(null));
    assert.equal(deck.length, 24);
    assert.equal(deck.filter((card) => card.source === "ambos").length, 0);
  });

  it("the next round has 20 cards that repeat nothing from round 1", async () => {
    const roomId = await room(guest);
    const first = await buildDeck(roomId, 1);
    const next = await buildDeck(roomId, 2);
    assert.equal(next.length, 20);
    const used = new Set(first.map((card) => card.catalogId));
    assert.ok(next.every((card) => !used.has(card.catalogId)));
  });

  const hostAlone = async () => {
    const id = createId();
    await db.insert(verJuntosRooms).values({
      id,
      hostUserId: host,
      tokenHash: `fil-idea46-${id}`,
      expiresAt: new Date(Date.now() + 48 * 3_600_000),
    });
    roomIds.push(id);
    return id;
  };
  const join = (id: string) => db.update(verJuntosRooms).set({ joinedAt: new Date(), guestUserId: guest }).where(eq(verJuntosRooms.id, id));

  it("FIL-IDEA46 · has the 24 cards ready as soon as the room is created, before anyone joins", async () => {
    const id = await hostAlone();
    assert.equal((await buildDeck(id)).length, 24);
    await assert.rejects(() => buildDeck(id, 2), /both people/);
  });

  it("FIL-IDEA46 · redoes the cards with the taste of both when the guest joins and the host has not voted", async () => {
    const id = await hostAlone();
    const before = await buildDeck(id);
    assert.equal(before.filter((card) => card.source === "ambos").length, 0);
    await join(id);
    assert.equal(await rebuildDeckOnJoin(id), true);
    const after = await buildDeck(id);
    assert.equal(after.length, 24);
    assert.deepEqual(new Set(after.filter((card) => card.source === "ambos").map((card) => card.catalogId)), new Set(sharedQueue));
  });

  it("FIL-IDEA46 · keeps the cards when the host already voted", async () => {
    const id = await hostAlone();
    const before = await buildDeck(id);
    await castVote(before[0].id, "host", true);
    await join(id);
    assert.equal(await rebuildDeckOnJoin(id), false);
    assert.deepEqual((await buildDeck(id)).map((card) => card.id), before.map((card) => card.id));
  });
});
