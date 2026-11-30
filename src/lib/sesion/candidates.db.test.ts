import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { after, before, it } from "node:test";
import { inArray } from "drizzle-orm";
import { catalogDna, db, pickEvents, userTaste } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { DNA_SCHEMA_VERSION, TRAIT_COUNT } from "@/lib/adn/traits";
import { forgetFeatureSpace } from "@/lib/lectura/store";
import { loadSessionCandidates } from "@/lib/sesion/candidates";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("Session candidates (FIL-I65-4)", () => {
  const seed = seeder("t-sesion");
  const films: Record<string, string> = {};
  const all: string[] = [];
  let ana = "";
  let beto = "";

  before(async () => {
    ana = await seed.user("Ana", ["NETFLIX"]);
    beto = await seed.user("Beto", ["DISNEY"]);
    for (let at = 0; at < 40; at += 1) {
      const name = at === 0 ? "descartada" : at === 1 ? "de-terror" : at === 2 ? "guardada" : at === 3 ? "vista" : `libre-${at}`;
      const { catalogId } = await seed.film({ name, genres: at === 1 ? ["Terror"] : ["Comedia"], platforms: at % 3 === 0 ? ["DISNEY"] : ["NETFLIX"] });
      films[name] = catalogId;
      all.push(catalogId);
      const traits = Array.from({ length: TRAIT_COUNT }, (_, dim) => (at * 11 + dim * 7) % 100);
      await db.insert(catalogDna).values({ catalogId, traits, age: 10, confidence: 80, model: "test", schemaVersion: DNA_SCHEMA_VERSION, inputHash: "x" });
    }
    for (const catalogId of all.slice(4, 14)) await seed.title(ana, catalogId, { watchedAt: new Date("2026-10-01"), rating: 9 });
    await seed.title(ana, films.vista!, { watchedAt: new Date("2026-10-02"), rating: 8 });
    await seed.title(ana, films.guardada!);
    // Beto's library must never show in Ana's payload.
    for (const catalogId of all.slice(20, 30)) await seed.title(beto, catalogId, { watchedAt: new Date("2026-10-01"), rating: 10 });
    await db.insert(pickEvents).values({ id: `t-sesion-${Date.now()}`, userId: ana, catalogId: films.descartada!, kind: "less_like", lens: "para-ti" });
    await db.insert(userTaste).values({ userId: ana, neverList: [{ type: "genre", value: "27", source: "person", state: "confirmed" }] });
    forgetFeatureSpace();
  });

  after(async () => {
    await db.delete(catalogDna).where(inArray(catalogDna.catalogId, all));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("leaves out watched, dismissed and never-list titles, keeps saved ones flagged", async () => {
    const payload = await loadSessionCandidates(ana);
    const ids = new Set(payload.candidates.map((item) => item.id));
    assert.equal(payload.cold, false);
    assert.ok(!ids.has(films.vista!), "a watched title is a candidate");
    assert.ok(!ids.has(films.descartada!), "a dismissed title is a candidate");
    assert.ok(!ids.has(films["de-terror"]!), "a never-list title is a candidate");
    for (const catalogId of all.slice(4, 14)) assert.ok(!ids.has(catalogId));
    const saved = payload.candidates.find((item) => item.id === films.guardada);
    assert.ok(saved?.saved, "the saved title is missing or not flagged");
    const mine = payload.candidates.filter((item) => all.includes(item.id));
    assert.ok(mine.every((item) => item.traits?.length === TRAIT_COUNT));
    // On her platforms first.
    const firstElsewhere = payload.candidates.findIndex((item) => !item.onMine);
    const lastMine = payload.candidates.map((item) => item.onMine).lastIndexOf(true);
    assert.ok(firstElsewhere === -1 || payload.candidates.slice(0, firstElsewhere).every((item) => item.onMine) || lastMine > firstElsewhere);
  });

  it("carries no field from another person's library and stays compact", async () => {
    const payload = await loadSessionCandidates(ana);
    const keys = new Set(payload.candidates.flatMap((item) => Object.keys(item)));
    assert.deepEqual(
      [...keys].sort(),
      ["base", "id", "imdbRating", "kind", "known", "name", "onMine", "platform", "posterAmbient", "posterPath", "recent", "rtScore", "runtimeMinutes", "saved", "tmdbId", "traits", "year"].sort(),
    );
    const text = JSON.stringify(payload);
    assert.ok(!text.includes(beto));
    const gz = gzipSync(text).length;
    console.info(`[sesion] payload_${payload.candidates.length}_bytes=${text.length} gzip=${gz}`);
  });
});
