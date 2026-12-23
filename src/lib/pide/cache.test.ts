import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { closeLocalPg } from "@/db/local-pg";
import { db, pideCache } from "@/db";
import { dbPideCache, loadLibraryVersion, pideFingerprint, PIDE_CACHE_HOURS, withPideCache, type PideCacheStore } from "@/lib/pide/cache";
import { runPide, type PideDeps } from "@/lib/pide/engine";
import type { PideContext, PideLibrary, PideProposal } from "@/lib/pide/request";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";
import type { WatchProvidersMxData } from "@/lib/watch-providers";

const library: PideLibrary = { input: { titles: [], lists: [], reviews: [], platforms: [], never: [] }, veins: [] };
const context: PideContext = { text: "algo de miedo", kind: "all", history: [], shown: [], unavailable: [], recent: [] };
const request = { text: "Algo de   MIEDO ", kind: "all", history: [], shown: [] };
const answer = (names: string[]) => JSON.stringify({ picks: names.map((n, i) => ({ title: n, original_title: n, year: 2000 + i, kind: "pelicula", why: `Por ${n}` })) });
const flat = { link: null, flatrate: [{ providerId: 8, name: "Netflix", logoPath: null, logoUrl: null }], rent: [], buy: [] } as WatchProvidersMxData;

const memoryStore = (): PideCacheStore & { rows: Map<string, { picks: readonly PideProposal[]; at: Date }> } => {
  const rows = new Map<string, { picks: readonly PideProposal[]; at: Date }>();
  return {
    rows,
    read: async (hash, now) => {
      const row = rows.get(hash);
      return row && now.getTime() - row.at.getTime() < PIDE_CACHE_HOURS * 3600_000 ? [...row.picks] : null;
    },
    write: async (hash, picks, now) => void rows.set(hash, { picks, at: now }),
  };
};

const engine = (overrides: Partial<PideDeps> & { ask: PideDeps["ask"] }): PideDeps => ({
  search: async (query) => [{ tmdbId: query.length * 1000 + query.charCodeAt(0), kind: "MOVIE", name: query, originalName: query, year: 2000 + ["Alfa", "Beta", "Gama"].indexOf(query), posterPath: null, popularity: 1 }],
  providers: async () => flat,
  excluded: new Set(),
  saved: new Set(),
  platforms: [],
  ...overrides,
});

const names = ["Alfa", "Beta", "Gama"];
/** A Claude double that counts calls and streams every pick. */
const claude = () => {
  const calls = { n: 0 };
  const ask: PideDeps["ask"] = async (_params, onItem) => {
    calls.n++;
    const text = answer(names);
    (JSON.parse(text).picks as unknown[]).forEach(onItem);
    return text;
  };
  return { ask, calls };
};

describe("pide cache · fingerprint", () => {
  it("is the same for the same words however they are spaced or cased, and differs by person data", () => {
    assert.equal(pideFingerprint(request, "1:1"), pideFingerprint({ ...request, text: "algo de miedo" }, "1:1"));
    assert.notEqual(pideFingerprint(request, "1:1"), pideFingerprint(request, "2:5"));
    assert.notEqual(pideFingerprint(request, "1:1"), pideFingerprint({ ...request, shown: ["X"] }, "1:1"));
    assert.notEqual(pideFingerprint(request, "1:1"), pideFingerprint({ ...request, kind: "MOVIE" }, "1:1"));
  });
});

describe("pide cache · reuse", () => {
  it("asks Claude once for two equal requests and replays the same titles", async () => {
    const store = memoryStore();
    const hash = pideFingerprint(request, "1:1");
    const { ask, calls } = claude();
    const first = await runPide(library, context, engine({ ask: withPideCache(ask, { enabled: true, hash, store }) }));
    const second = await runPide(library, context, engine({ ask: withPideCache(ask, { enabled: true, hash, store }) }));
    assert.equal(calls.n, 1);
    assert.deepEqual(second?.titles.map((t) => t.name), first?.titles.map((t) => t.name));
    assert.equal(second?.titles.length, 3);
  });

  it("asks again for another person's hash or a changed library", async () => {
    const store = memoryStore();
    const { ask, calls } = claude();
    for (const version of ["1:1", "1:1", "2:9"]) {
      await runPide(library, context, engine({ ask: withPideCache(ask, { enabled: true, hash: pideFingerprint(request, version), store }) }));
    }
    assert.equal(calls.n, 2);
    await runPide(library, context, engine({ ask: withPideCache(ask, { enabled: true, hash: pideFingerprint(request, "1:1") + "-otra", store }) }));
    assert.equal(calls.n, 3);
  });

  it("checks a reused answer again: Mexico, watched and Quiero ver", async () => {
    const store = memoryStore();
    const hash = pideFingerprint(request, "1:1");
    const { ask, calls } = claude();
    await runPide(library, context, engine({ ask: withPideCache(ask, { enabled: true, hash, store }) }));
    const seen = (await runPide(library, context, engine({ ask: withPideCache(claude().ask, { enabled: true, hash, store }) })))!.titles;
    const watched = seen[0]!.key;
    const saved = seen[1]!.key;
    const again = claude();
    const out = await runPide(
      library,
      context,
      engine({
        ask: withPideCache(again.ask, { enabled: true, hash, store }),
        excluded: new Set([watched]),
        saved: new Set([saved]),
        providers: async (tmdbId) => (`M${tmdbId}` === seen[2]!.key ? { link: null, flatrate: [], rent: [], buy: [] } : flat),
      }),
    );
    assert.equal(calls.n, 1);
    assert.equal(out?.titles.some((t) => t.key === watched), false, "watched is dropped");
    assert.equal(out?.titles.some((t) => t.key === seen[2]!.key), false, "not in Mexico is dropped");
    assert.equal(out?.titles.find((t) => t.key === saved)?.saved, true, "saved is marked");
  });

  it("with the AI switch off it neither reads nor writes", async () => {
    let touched = 0;
    const store: PideCacheStore = { read: async () => (touched++, null), write: async () => void touched++ };
    const { ask, calls } = claude();
    const wrapped = withPideCache(ask, { enabled: false, hash: "h", store });
    await wrapped({} as never, () => undefined);
    await wrapped({} as never, () => undefined);
    assert.equal(touched, 0);
    assert.equal(calls.n, 2);
  });

  it("does not reuse rows older than six hours", async () => {
    const store = memoryStore();
    const { ask, calls } = claude();
    let now = new Date("2026-12-23T10:00:00Z");
    const make = () => withPideCache(ask, { enabled: true, hash: "h", store, now: () => now });
    await runPide(library, context, engine({ ask: make() }));
    now = new Date("2026-12-23T15:59:00Z");
    await runPide(library, context, engine({ ask: make() }));
    assert.equal(calls.n, 1);
    now = new Date("2026-12-23T16:01:00Z");
    await runPide(library, context, engine({ ask: make() }));
    assert.equal(calls.n, 2);
  });
});

describeWithDb("pide cache · table", () => {
  const seed = seeder("t-pide-cache");
  let ana = "";
  before(async () => {
    ana = await seed.user("Ana", ["NETFLIX"]);
  });
  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("keeps proposals under the hash, never the words, and drops rows past six hours", async () => {
    const store = dbPideCache(ana);
    const proposal: PideProposal = { title: "Alfa", originalTitle: "Alfa", year: 2001, kind: "MOVIE", why: "Por Alfa" };
    const t0 = new Date("2026-12-23T10:00:00Z");
    await store.write("hash-nuevo", [proposal], t0);
    const [row] = await db.select().from(pideCache).where(eq(pideCache.userId, ana));
    assert.equal(row?.hash, "hash-nuevo");
    assert.doesNotMatch(JSON.stringify(row), /miedo/i);
    assert.deepEqual(await store.read("hash-nuevo", new Date("2026-12-23T15:00:00Z")), [proposal]);
    assert.equal(await store.read("hash-nuevo", new Date("2026-12-23T16:01:00Z")), null);
    await store.write("otro", [proposal], new Date("2026-12-23T17:00:00Z"));
    const left = await db.select().from(pideCache).where(eq(pideCache.userId, ana));
    assert.deepEqual(left.map((r) => r.hash), ["otro"]);
  });

  it("the library version changes when a title is added", async () => {
    const before = await loadLibraryVersion(ana);
    const film = await seed.film({ name: "pide-cache-film", genres: ["Terror"], platforms: ["NETFLIX"] });
    await seed.title(ana, film.catalogId, { rating: 8 });
    assert.notEqual(await loadLibraryVersion(ana), before);
  });
});
