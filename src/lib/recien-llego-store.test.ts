import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq } from "drizzle-orm";
import { catalog, db } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { getRecienLlego } from "@/lib/recien-llego-store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

const seed = seeder("fil-i75-1");
// A fixed «now» years ahead: rows other suites stamp with the real clock stay out of the window.
const NOW = new Date("2031-03-15T18:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);

describeWithDb("Recién llegó: 14-day read (FIL-I75-1)", () => {
  let userId = "";
  const ids: Record<string, string> = {};

  const arrive = async (
    key: string,
    input: { platform: "LIONSGATE" | "MUBI"; arrivedDaysAgo: number; year?: number; kind?: "MOVIE" | "SERIES" },
  ) => {
    const { catalogId } = await seed.film({
      name: `Llegada ${key}`,
      platforms: [input.platform],
      year: input.year ?? 2018,
      kind: input.kind,
    });
    await db
      .update(catalog)
      .set({ availableSince: daysAgo(input.arrivedDaysAgo), overview: `Sinopsis ${key}`, imdbRating: 7.4 })
      .where(eq(catalog.id, catalogId));
    ids[key] = catalogId;
  };

  before(async () => {
    userId = await seed.user("Llega", ["MUBI", "LIONSGATE"]);
    await arrive("hoy", { platform: "LIONSGATE", arrivedDaysAgo: 0 });
    await arrive("trece", { platform: "MUBI", arrivedDaysAgo: 13, kind: "SERIES" });
    await arrive("estreno", { platform: "MUBI", arrivedDaysAgo: 9, year: 2031 });
    await arrive("vista", { platform: "LIONSGATE", arrivedDaysAgo: 3 });
    await arrive("vieja", { platform: "LIONSGATE", arrivedDaysAgo: 15 });
    await arrive("futura", { platform: "LIONSGATE", arrivedDaysAgo: -1 });
    await seed.title(userId, ids.vista!, { watchedAt: daysAgo(1) });
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  const mine = (rows: { catalogId: string }[]) => {
    const names = new Map(Object.entries(ids).map(([key, id]) => [id, key]));
    return rows.flatMap((row) => (names.has(row.catalogId) ? [names.get(row.catalogId)!] : []));
  };

  it("covers 14 days, premieres first, and skips watched, older and future rows", async () => {
    const { arrivals } = await getRecienLlego(userId, ["MUBI", "LIONSGATE"], NOW);
    assert.deepEqual(mine(arrivals), ["estreno", "hoy", "trece"]);
  });

  it("carries the synopsis, the rating, the premiere mark and the platform", async () => {
    const { arrivals } = await getRecienLlego(userId, ["MUBI", "LIONSGATE"], NOW);
    const premiere = arrivals.find((row) => row.catalogId === ids.estreno)!;
    assert.equal(premiere.overview, "Sinopsis estreno");
    assert.equal(premiere.imdbRating, 7.4);
    assert.equal(premiere.premiere, true);
    assert.equal(premiere.platform, "MUBI");
    const older = arrivals.find((row) => row.catalogId === ids.hoy)!;
    assert.equal(older.premiere, false);
    assert.equal(older.platform, "LIONSGATE");
  });

  it("counts arrivals per platform in the user's order", async () => {
    const { platforms } = await getRecienLlego(userId, ["MUBI", "LIONSGATE"], NOW);
    assert.deepEqual(platforms, [
      { platform: "MUBI", count: 2 },
      { platform: "LIONSGATE", count: 1 },
    ]);
  });

  it("only reads the user's platforms", async () => {
    const { arrivals, platforms } = await getRecienLlego(userId, ["LIONSGATE"], NOW);
    assert.deepEqual(mine(arrivals), ["hoy"]);
    assert.deepEqual(platforms, [{ platform: "LIONSGATE", count: 1 }]);
    assert.deepEqual(await getRecienLlego(userId, [], NOW), { arrivals: [], platforms: [] });
  });
});
