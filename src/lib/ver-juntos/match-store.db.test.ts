import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, it } from "node:test";
import { eq } from "drizzle-orm";
import { catalog, db, verJuntosCards, verJuntosRooms } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { seeder } from "@/lib/test-support/seed";
import { loadRoomResult, loadRoomStatus } from "@/lib/ver-juntos/match-store";
import { castVote } from "@/lib/ver-juntos/votes";

const seed = seeder("fil-i68-5");
const roomId = "fil-i68-5-room";

const offer = (providerId: number, name: string) => ({ link: null, flatrate: [{ providerId, name, logoPath: null }], rent: [], buy: [] });

describeWithDb("Ver juntos match (FIL-I68-5)", () => {
  after(async () => {
    await db.delete(verJuntosRooms).where(eq(verJuntosRooms.id, roomId));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("shows progress, then the match with the shared platform, and never a single vote", async () => {
    const host = await seed.user("Host", ["NETFLIX", "PRIME"]);
    const guest = await seed.user("Guest", ["PRIME", "DISNEY"]);
    const films = [
      await seed.film({ name: "Uno", year: 2020 }),
      await seed.film({ name: "Dos", year: 2021 }),
      await seed.film({ name: "Tres", year: 2022 }),
    ];
    // Uno streams on Netflix and Prime (Prime is the one both have); Dos only on Netflix.
    await db.update(catalog).set({ watchProvidersMx: { ...offer(8, "Netflix"), flatrate: [{ providerId: 8, name: "Netflix", logoPath: null }, { providerId: 119, name: "Amazon Prime Video", logoPath: null }] } }).where(eq(catalog.id, films[0].catalogId));
    await db.update(catalog).set({ watchProvidersMx: offer(8, "Netflix") }).where(eq(catalog.id, films[1].catalogId));
    await db.insert(verJuntosRooms).values({ id: roomId, hostUserId: host, guestUserId: guest, joinedAt: new Date(), tokenHash: "fil-i68-5-hash", expiresAt: new Date(Date.now() + 3_600_000) });
    const ids = films.map((_, i) => `fil-i68-5-card-${i + 1}`);
    await db.insert(verJuntosCards).values(films.map((f, i) => ({ id: ids[i], roomId, catalogId: f.catalogId, position: i + 1, source: "ambos" })));

    assert.equal((await loadRoomStatus(roomId, "host"))?.state, "votando");
    for (const [i, yes] of [true, true, false].entries()) await castVote(ids[i], "host", yes);
    await castVote(ids[0], "guest", true);
    const waiting = await loadRoomStatus(roomId, "host");
    assert.deepEqual(waiting, { state: "esperando-al-otro", total: 3, mine: 3, theirs: 1 });
    assert.deepEqual(Object.keys(waiting ?? {}).sort(), ["mine", "state", "theirs", "total"]);

    await castVote(ids[1], "guest", false);
    await castVote(ids[2], "guest", false);
    assert.equal((await loadRoomStatus(roomId, "guest"))?.state, "resultado");

    const result = await loadRoomResult(roomId);
    assert.equal(result?.compatibility, 67); // agreed on Uno and Tres, split on Dos
    assert.deepEqual(result?.matches.map((m) => [m.title, m.platformKey, m.platform]), [["Uno", "PRIME", "Prime Video"]]);
    assert.deepEqual(result?.closest, []);
  });

  it("with no match lists the closest cards from the deck, without reading votes", async () => {
    await db.delete(verJuntosCards).where(eq(verJuntosCards.roomId, roomId));
    const films = await db.select({ id: catalog.id }).from(catalog).where(eq(catalog.id, (await seed.film({ name: "Cuatro", year: 2023 })).catalogId));
    await db.insert(verJuntosCards).values([{ id: "fil-i68-5-card-9", roomId, catalogId: films[0].id, position: 1, source: "plataformas" }]);
    await castVote("fil-i68-5-card-9", "host", true);
    await castVote("fil-i68-5-card-9", "guest", false);
    const result = await loadRoomResult(roomId);
    assert.equal(result?.matches.length, 0);
    assert.equal(result?.compatibility, 0);
    assert.deepEqual(result?.closest.map((m) => m.title), ["Cuatro"]);
  });
});
