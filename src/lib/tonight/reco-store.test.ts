import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, afterEach, beforeEach, it, mock } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { catalog, db, tonightRecos } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { setApiUsageWriterForTests } from "@/lib/api-usage";
import { catalogIdFor } from "@/lib/catalog";
import { seeder } from "@/lib/test-support/seed";
import { computeRecosForUser } from "@/lib/tonight/reco-store";

/** Every statement this file sends, to count the ones that touch Catalog. */
const statements: string[] = [];
type LocalPgGlobal = { __filmiaLocalPgFetch?: typeof fetch };
const localPg = globalThis as LocalPgGlobal;
const send = localPg.__filmiaLocalPgFetch;
if (send) {
  localPg.__filmiaLocalPgFetch = (url, init) => {
    const body = JSON.parse(String(init?.body)) as { query: string } | { queries: { query: string }[] };
    statements.push(...("queries" in body ? body.queries : [body]).map((item) => item.query));
    return send(url, init);
  };
}

const seed = seeder("reco-store");
const DRAMA = { id: 18, name: "Drama" };
const KEYWORDS = [{ id: 4242, name: "faro" }];

const listed = (tmdbId: number) => ({
  id: tmdbId,
  title: `Película ${tmdbId}`,
  original_title: `Film ${tmdbId}`,
  release_date: "2020-05-01",
  genre_ids: [DRAMA.id],
  vote_average: 8,
  vote_count: 5000,
  poster_path: null,
});

describeWithDb("Recomendaciones · films already in Catalog (FIL-116)", () => {
  const key = process.env.TMDB_API_KEY;
  const newIds: string[] = [];

  beforeEach(() => {
    process.env.TMDB_API_KEY = "test-tmdb-key";
    setApiUsageWriterForTests(async () => {});
  });

  afterEach(() => {
    mock.restoreAll();
    setApiUsageWriterForTests();
    process.env.TMDB_API_KEY = key;
  });

  after(async () => {
    await seed.cleanup();
    if (newIds.length) await db.delete(catalog).where(inArray(catalog.id, newIds));
    await closeLocalPg();
  });

  it("an enriched film costs no insert and no read back; a bare or new one is still created and enriched", async () => {
    const user = await seed.user("Reco", ["NETFLIX"]);
    const loved = await seed.film({ name: "La semilla" });
    await db.update(catalog).set({ tmdbKeywords: KEYWORDS }).where(eq(catalog.id, loved.catalogId));
    await seed.title(user, loved.catalogId, { watchedAt: new Date(), rating: 10 });

    const enriched = [];
    for (let index = 0; index < 5; index += 1) {
      const film = await seed.film({ name: `Enriquecida ${index}`, platforms: ["NETFLIX"] });
      await db.update(catalog).set({ tmdbKeywords: KEYWORDS }).where(eq(catalog.id, film.catalogId));
      enriched.push(film);
    }
    const bare = await seed.film({ name: "Solo el nombre", platforms: ["NETFLIX"] });
    const newTmdbId = loved.tmdbId + 150;
    const newId = catalogIdFor("MOVIE", newTmdbId);
    newIds.push(newId);

    const pool = [...enriched, bare].map((film) => film.tmdbId).concat(newTmdbId);
    mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
      const { pathname } = new URL(input instanceof Request ? input.url : input);
      const detail = pathname.match(/\/movie\/(\d+)$/);
      const body = detail
        ? { ...listed(Number(detail[1])), genres: [DRAMA], runtime: 100, keywords: { keywords: KEYWORDS }, credits: { cast: [], crew: [] } }
        : /recommendations|discover/.test(pathname)
          ? { results: pool.map(listed) }
          : {};
      return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
    });

    statements.length = 0;
    const result = await computeRecosForUser(user);
    const inserts = statements.filter((query) => /^insert into "Catalog"/i.test(query)).length;

    assert.equal(result.ok, true);
    assert.equal(result.stats.materialized, 1);
    assert.equal(inserts, 2, "only the bare film and the new one go through findOrCreateCatalog");

    const stored = await db.query.tonightRecos.findMany({ where: eq(tonightRecos.userId, user) });
    assert.deepEqual(
      stored.sort((a, b) => a.rank - b.rank).map((row) => row.catalogId),
      result.picks.map((pick) => pick.catalogId),
    );
    assert.deepEqual(
      new Set(stored.map((row) => row.catalogId)),
      new Set([...enriched.map((film) => film.catalogId), bare.catalogId, newId]),
    );
    const filled = await db.query.catalog.findMany({ where: inArray(catalog.id, [bare.catalogId, newId]) });
    for (const row of filled) assert.deepEqual(row.tmdbKeywords, KEYWORDS);
  });
});
