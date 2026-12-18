import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { catalog, db } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";
import { isRecentPremiere, PREMIERE_WINDOW_DAYS } from "@/lib/watch-providers-arrival";
import { persistWatchProviders } from "@/lib/watch-providers-cache";
import type { WatchProvidersMxData } from "@/lib/watch-providers";

const NOW = new Date("2032-05-20T18:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const dayAgo = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString().slice(0, 10);

const NETFLIX: WatchProvidersMxData = {
  link: null,
  flatrate: [{ providerId: 8, name: "Netflix", logoPath: null, logoUrl: null }],
  rent: [],
  buy: [],
};
const NONE: WatchProvidersMxData = { link: null, flatrate: [], rent: [], buy: [] };

describe("recent premiere rule (FIL-I84-2)", () => {
  it("counts a release from the last four weeks, today included", () => {
    assert.equal(PREMIERE_WINDOW_DAYS, 28);
    assert.equal(isRecentPremiere(dayAgo(14), NOW), true);
    assert.equal(isRecentPremiere(dayAgo(0), NOW), true);
    assert.equal(isRecentPremiere(dayAgo(28), NOW), true);
  });

  it("does not count an older release, a future one or an unknown date", () => {
    assert.equal(isRecentPremiere(dayAgo(29), NOW), false);
    assert.equal(isRecentPremiere(dayAgo(365), NOW), false);
    assert.equal(isRecentPremiere(dayAgo(-3), NOW), false);
    assert.equal(isRecentPremiere(null, NOW), false);
    assert.equal(isRecentPremiere("not-a-date", NOW), false);
  });
});

describeWithDb("a premiere that arrives already on a platform (FIL-I84-2)", () => {
  const seed = seeder("fil-i84-2");

  const firstLook = async (name: string, year: number) => {
    const { catalogId } = await seed.film({ name, platforms: [], year });
    await db
      .update(catalog)
      .set({ watchProvidersMx: null, watchProvidersFetchedAt: null, availableSince: null, arrivalOrigin: null })
      .where(eq(catalog.id, catalogId));
    return catalogId;
  };

  const read = async (catalogId: string) => {
    const [row] = await db
      .select({ availableSince: catalog.availableSince, arrivalOrigin: catalog.arrivalOrigin })
      .from(catalog)
      .where(eq(catalog.id, catalogId));
    return row!;
  };

  before(async () => {
    await seed.user("Estrena", []);
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("stamps a two-week-old premiere already on Netflix at its first look, origin «estreno»", async () => {
    const id = await firstLook("Estreno reciente FIL-I84-2", 2032);
    await persistWatchProviders(id, NETFLIX, { now: NOW, releaseDate: dayAgo(14) });
    const row = await read(id);
    assert.equal(row.availableSince?.toISOString(), NOW.toISOString());
    assert.equal(row.arrivalOrigin, "estreno");
  });

  it("leaves a year-old title on Netflix as a baseline at its first look", async () => {
    const id = await firstLook("Título de hace un año FIL-I84-2", 2031);
    await persistWatchProviders(id, NETFLIX, { now: NOW, releaseDate: dayAgo(365) });
    const row = await read(id);
    assert.equal(row.availableSince, null);
    assert.equal(row.arrivalOrigin, null);
  });

  it("does not stamp a recent premiere with no subscription offer", async () => {
    const id = await firstLook("Estreno sin plataforma FIL-I84-2", 2032);
    await persistWatchProviders(id, NONE, { now: NOW, releaseDate: dayAgo(14) });
    const row = await read(id);
    assert.equal(row.availableSince, null);
    assert.equal(row.arrivalOrigin, null);
  });

  it("keeps an earlier stamp and its origin on a later look", async () => {
    const id = await firstLook("Estreno revisado FIL-I84-2", 2032);
    await persistWatchProviders(id, NETFLIX, { now: NOW, releaseDate: dayAgo(14) });
    const later = new Date(NOW.getTime() + 2 * DAY);
    await persistWatchProviders(id, NETFLIX, { now: later, releaseDate: dayAgo(16) });
    const row = await read(id);
    assert.equal(row.availableSince?.toISOString(), NOW.toISOString());
    assert.equal(row.arrivalOrigin, "estreno");
  });

  it("marks an offer that appears after a look without one as «revision»", async () => {
    const id = await firstLook("Llega por revisión FIL-I84-2", 2020);
    await persistWatchProviders(id, NONE, { now: NOW });
    const later = new Date(NOW.getTime() + DAY);
    await persistWatchProviders(id, NETFLIX, { now: later });
    const row = await read(id);
    assert.equal(row.availableSince?.toISOString(), later.toISOString());
    assert.equal(row.arrivalOrigin, "revision");
  });
});
