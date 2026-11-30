import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { catalogDna, db, titles, userLectura } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { DNA_SCHEMA_VERSION, TRAIT_COUNT, traitIndex } from "@/lib/adn/traits";
import { forgetFeatureSpace, isFresh, libraryVersion, loadLectura } from "@/lib/lectura/store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("La lectura stored per person (FIL-I65-3)", () => {
  const seed = seeder("t-lectura");
  const ids: string[] = [];
  let userId = "";
  let coldId = "";

  before(async () => {
    userId = await seed.user("Lectora", ["NETFLIX"]);
    coldId = await seed.user("Nueva", ["NETFLIX"]);
    const raro = traitIndex("raro");
    for (let at = 0; at < 60; at += 1) {
      const { catalogId } = await seed.film({ name: `lectura-${at}`, genres: ["Drama"] });
      ids.push(catalogId);
      const traits = Array.from({ length: TRAIT_COUNT }, (_, dim) => (at * 13 + dim * 29) % 100);
      traits[raro] = at < 30 ? 90 : 10;
      await db.insert(catalogDna).values({ catalogId, traits, age: 12, confidence: 80, model: "test", schemaVersion: DNA_SCHEMA_VERSION, inputHash: "x" });
    }
    // Twelve strange titles watched and loved: the reading should favour the other strange ones.
    for (const catalogId of ids.slice(0, 12)) await seed.title(userId, catalogId, { watchedAt: new Date("2026-10-01"), rating: 9 });
    forgetFeatureSpace();
  });

  after(async () => {
    await db.delete(catalogDna).where(inArray(catalogDna.catalogId, ids));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("stores a reading, reuses it while nothing changes and recomputes when the library changes", async () => {
    const first = await loadLectura(userId);
    assert.equal(first.cold, false);
    assert.equal(first.evidence, 12);
    const ours = first.top.filter((item) => ids.includes(item.catalogId));
    assert.ok(!ours.some((item) => ids.slice(0, 12).includes(item.catalogId)), "watched titles are never in the reading");
    const strangeFirst = ours.slice(0, 10).filter((item) => ids.indexOf(item.catalogId) < 30).length;
    assert.ok(strangeFirst >= 7, `${strangeFirst} of the first 10 share the library's strangeness`);

    // Reuse depends on the catalog too, which other suites change while this one runs: check the
    // rule itself and that the stored row carries the versions it came from.
    const stored = (await db.select().from(userLectura).where(eq(userLectura.userId, userId)))[0]!;
    assert.equal(stored.libraryVersion, await libraryVersion(userId));
    assert.ok(isFresh(stored, stored.libraryVersion, stored.catalogVersion));
    assert.ok(!isFresh(stored, "other", stored.catalogVersion));
    assert.ok(!isFresh(stored, stored.libraryVersion, "other"));
    assert.ok(!isFresh(null, "a", "b"));

    await db.update(titles).set({ rating: 3, updatedAt: new Date(Date.now() + 1000) }).where(and(eq(titles.userId, userId), eq(titles.catalogId, ids[0]!)));
    const changed = await loadLectura(userId, "solo", new Date(Date.now() + 2000));
    assert.notEqual(changed.computedAt.getTime(), first.computedAt.getTime());
    const rows = await db.select().from(userLectura).where(eq(userLectura.userId, userId));
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.situation, "solo");
  });

  it("a person with no evidence is cold", async () => {
    const reading = await loadLectura(coldId);
    assert.equal(reading.cold, true);
    assert.equal(reading.evidence, 0);
  });
});
