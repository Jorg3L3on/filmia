import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { db, paraTiDeals, paraTiPool } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { storeDeal } from "@/lib/para-ti/deal-store";
import { DEFAULT_FILTERS } from "@/lib/para-ti/rank";
import { forgetParaTiCaches, loadAntojoTitles } from "@/lib/para-ti/store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("a stored deal leads the mazo (FIL-I64-5)", () => {
  const seed = seeder("t-reparto");
  let ana = "";
  const films: string[] = [];

  before(async () => {
    ana = await seed.user("Ana", ["NETFLIX"]);
    for (let index = 0; index < 6; index += 1) {
      films.push((await seed.film({ name: `reparto-${index}`, genres: ["Comedia"], platforms: index === 5 ? ["DISNEY"] : ["NETFLIX"] })).catalogId);
    }
    await db.insert(paraTiPool).values(films.map((catalogId, rank) => ({ antojo: "reir", kind: "MOVIE" as const, catalogId, rank, voteAverage: 7, voteCount: 900 })));
    forgetParaTiCaches();
  });

  after(async () => {
    await db.delete(paraTiPool).where(inArray(paraTiPool.catalogId, films));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("without a deal the scorer orders and the short reasons show", async () => {
    const titles = (await loadAntojoTitles(ana, "reir", DEFAULT_FILTERS)).titles;
    assert.equal(titles.length, 5);
    assert.ok(titles.every((title) => !title.reason?.startsWith("Escrita:")));
  });

  it("a fresh deal is dealt first with its reasons; today's filters still apply; a stale one is ignored", async () => {
    const now = new Date();
    await storeDeal(ana, "reir", [
      { catalogId: films[5], reason: "Escrita: fuera de tus plataformas." },
      { catalogId: films[3], reason: "Escrita: la primera." },
      { catalogId: films[1], reason: null },
    ], null, now);
    const titles = (await loadAntojoTitles(ana, "reir", DEFAULT_FILTERS)).titles;
    assert.deepEqual(titles.slice(0, 2).map((title) => title.catalogId), [films[3], films[1]], "films[5] is not on her platforms today");
    assert.equal(titles[0]!.reason, "Escrita: la primera.");
    assert.ok(!titles[1]!.reason?.startsWith("Escrita:"), "a failed reason shows the scorer's");
    const all = (await loadAntojoTitles(ana, "reir", { ...DEFAULT_FILTERS, onlyMine: false })).titles;
    assert.equal(all[0]!.catalogId, films[5]);

    await db
      .update(paraTiDeals)
      .set({ fetchedAt: new Date(now.getTime() - 9 * 24 * 60 * 60 * 1000) })
      .where(and(eq(paraTiDeals.userId, ana), eq(paraTiDeals.antojo, "reir")));
    const stale = (await loadAntojoTitles(ana, "reir", DEFAULT_FILTERS)).titles;
    assert.ok(stale.every((title) => !title.reason?.startsWith("Escrita:")));
  });
});
