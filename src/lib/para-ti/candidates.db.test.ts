import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { inArray } from "drizzle-orm";
import { db, paraTiCandidates, paraTiPool } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { forgetUserAffinity } from "@/lib/affinity-store";
import { DEFAULT_FILTERS } from "@/lib/para-ti/rank";
import { forgetParaTiCaches, loadAntojoTitles } from "@/lib/para-ti/store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("per-person candidates in the antojo (FIL-I64-4)", () => {
  const seed = seeder("t-candidatos");
  let ana = "";
  let beto = "";
  const shared: string[] = [];
  const own: string[] = [];

  before(async () => {
    ana = await seed.user("Ana", ["NETFLIX"]);
    beto = await seed.user("Beto", ["NETFLIX"]);
    for (let index = 0; index < 4; index += 1) {
      shared.push((await seed.film({ name: `compartida-${index}`, genres: ["Comedia"], platforms: ["NETFLIX"] })).catalogId);
      own.push((await seed.film({ name: `propia-${index}`, genres: ["Comedia"], platforms: ["NETFLIX"] })).catalogId);
    }
    await db.insert(paraTiPool).values(shared.map((catalogId, rank) => ({ antojo: "reir", kind: "MOVIE" as const, catalogId, rank, voteAverage: 7, voteCount: 900 })));
    await db.insert(paraTiCandidates).values(
      own.map((catalogId, index) => ({ userId: ana, catalogId, antojo: "reir", source: "recs", vein: index < 2 ? "parodia" : null, seed: "Aterriza como puedas" })),
    );
    forgetParaTiCaches();
  });

  after(async () => {
    await db.delete(paraTiPool).where(inArray(paraTiPool.catalogId, shared));
    await seed.cleanup();
    await closeLocalPg();
  });

  const ids = (titles: ReadonlyArray<{ catalogId: string }>) => new Set(titles.map((title) => title.catalogId));

  it("deals the person's own candidates with the shared pool, and only to that person", async () => {
    forgetUserAffinity(ana);
    const anas = ids((await loadAntojoTitles(ana, "reir", DEFAULT_FILTERS)).titles);
    for (const id of [...shared, ...own]) assert.ok(anas.has(id));
    const betos = ids((await loadAntojoTitles(beto, "reir", DEFAULT_FILTERS)).titles);
    for (const id of own) assert.equal(betos.has(id), false, "Ana's candidates are hers");
  });

  it("«Más de …» filters the mazo to one vein", async () => {
    const shown = ids((await loadAntojoTitles(ana, "reir", { ...DEFAULT_FILTERS, vein: "parodia" })).titles);
    assert.deepEqual([...shown].sort(), own.slice(0, 2).sort());
  });

  it("makes no TMDB or Claude call while rendering an antojo", async () => {
    const original = globalThis.fetch;
    const calls: string[] = [];
    globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
      calls.push(String(input instanceof Request ? input.url : input));
      throw new Error("no network while rendering");
    }) as typeof fetch;
    try {
      forgetParaTiCaches();
      forgetUserAffinity(ana);
      await loadAntojoTitles(ana, "reir", DEFAULT_FILTERS);
      await loadAntojoTitles(ana, "llorar", DEFAULT_FILTERS);
    } finally {
      globalThis.fetch = original;
    }
    assert.deepEqual(calls.filter((url) => /themoviedb|anthropic/.test(url)), []);
  });
});
