import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq } from "drizzle-orm";
import { catalog, db } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { loadWeekArrivals } from "@/lib/recien-llego/admin-arrivals";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";
import {
  WATCH_PROVIDERS_REFRESH_BATCH,
  selectWatchProvidersRefresh,
} from "@/lib/watch-providers-refresh";

const seed = seeder("fil-i75-4");
// A fixed «now» years ahead: every row other suites wrote with the real clock is stale here too.
const NOW = new Date("2031-03-15T18:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);

describeWithDb("daily availability check: what goes first (FIL-I75-4)", () => {
  const ids: Record<string, string> = {};

  const film = async (key: string, year: number, checkedDaysAgo: number | null) => {
    const { catalogId } = await seed.film({ name: `Revisión ${key}`, platforms: ["MUBI"], year });
    await db
      .update(catalog)
      .set({ watchProvidersFetchedAt: checkedDaysAgo == null ? null : daysAgo(checkedDaysAgo) })
      .where(eq(catalog.id, catalogId));
    ids[key] = catalogId;
  };

  before(async () => {
    const userId = await seed.user("Revisa", ["MUBI"]);
    // An old film someone still wants to see, checked a month ago...
    await film("vieja", 2018, 30);
    await seed.title(userId, ids.vieja!);
    // ...against a premiere nobody saved yet, checked only eight days ago.
    await film("estreno", 2031, 8);
    // A premiere checked three days ago is due again (premieres look every two days).
    await film("estreno-reciente", 2030, 3);
    // One checked yesterday is not.
    await film("estreno-ayer", 2031, 1);
    // An old film checked three days ago keeps the weekly rhythm.
    await film("vieja-reciente", 2018, 3);
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  const order = async () => {
    const rows = await selectWatchProvidersRefresh(100_000, NOW);
    const names = new Map(Object.entries(ids).map(([key, id]) => [id, key]));
    return rows.flatMap((row) => (names.has(row.id) ? [names.get(row.id)!] : []));
  };

  it("checks an unchecked premiere before a 2018 film, even one in a Quiero ver", async () => {
    const mine = await order();
    assert.ok(mine.includes("estreno") && mine.includes("vieja"), mine.join(","));
    assert.ok(mine.indexOf("estreno") < mine.indexOf("vieja"), mine.join(","));
  });

  it("looks at premieres every two days and at the rest every week", async () => {
    const mine = await order();
    assert.ok(mine.includes("estreno-reciente"), mine.join(","));
    assert.ok(!mine.includes("estreno-ayer"), mine.join(","));
    assert.ok(!mine.includes("vieja-reciente"), mine.join(","));
  });

  it("checks more titles per run than before", () => {
    assert.ok(WATCH_PROVIDERS_REFRESH_BATCH > 150);
  });

  it("counts the arrivals noticed in the last seven days for /admin", async () => {
    // Its own «now», far from every other suite's rows.
    const weekNow = new Date("2033-07-01T18:00:00Z");
    const arrived = async (key: string, days: number) => {
      const { catalogId } = await seed.film({ name: `Llegada semana ${key}`, platforms: ["MUBI"], year: 2033 });
      await db
        .update(catalog)
        .set({ availableSince: new Date(weekNow.getTime() - days * DAY) })
        .where(eq(catalog.id, catalogId));
    };
    await arrived("hoy", 0);
    await arrived("seis", 6);
    await arrived("ocho", 8);
    await arrived("futura", -1);
    assert.equal(await loadWeekArrivals(weekNow), 2);
  });
});
