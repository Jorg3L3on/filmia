import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dampedVeins, memoryExclusions, paraTiLens, parseParaTiLens, type MemoryEvent } from "./memory";
import { buildDimensions, neverChipFor } from "./taste";
import type { TonightTitle } from "@/lib/tonight/types";

const NOW = new Date("2026-11-29T16:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const event = (extra: Partial<MemoryEvent>): MemoryEvent => ({ catalogId: "c1", kind: "passed", lens: "para-ti:reir", createdAt: new Date(NOW.getTime() - DAY), ...extra });

describe("the mazo's memory (FIL-I64-6)", () => {
  it("reads and writes its lens", () => {
    assert.equal(paraTiLens("reir", "parodia"), "para-ti:reir:parodia");
    assert.deepEqual(parseParaTiLens("para-ti:reir:parodia"), { antojo: "reir", vein: "parodia" });
    assert.deepEqual(parseParaTiLens("afinidad:alta"), { antojo: null, vein: null });
  });

  it("keeps a passed card out of its antojo for three weeks and «Hoy no» out everywhere for two", () => {
    const events = [event({}), event({ catalogId: "c2", kind: "not_today", lens: "para-ti:joya" }), event({ catalogId: "c3", createdAt: new Date(NOW.getTime() - 22 * DAY) })];
    assert.deepEqual([...memoryExclusions(events, "reir", NOW)].sort(), ["c1", "c2"]);
    assert.deepEqual([...memoryExclusions(events, "joya", NOW)], ["c2"]);
  });

  it("damps a vein passed three times in a week, counting only after the last portrait", () => {
    const passes = [1, 2, 3].map((n) => event({ catalogId: `p${n}`, lens: "para-ti:reir:parodia", createdAt: new Date(NOW.getTime() - n * DAY) }));
    assert.deepEqual([...dampedVeins(passes, NOW, null)], ["parodia"]);
    assert.equal(dampedVeins(passes, NOW, new Date(NOW.getTime() - 2.5 * DAY)).size, 0);
    assert.equal(dampedVeins(passes.slice(0, 2), NOW, null).size, 0);
  });
});

describe("the «No veo …» chip (FIL-I64-6)", () => {
  const title = (extra: Partial<TonightTitle>): TonightTitle => ({
    id: Math.random().toString(36), name: "x", kind: "MOVIE", year: 2000, runtimeMinutes: 100, imdbRating: 7, imdbVotes: 1, genres: [{ id: 35, name: "Comedia" }], keywords: [], people: [], originalLanguage: "en",
    platform: null, flatrate: [], availableOnMine: false, watchedAt: new Date("2025-01-01"), rating: 8, review: null, seriesStatus: null, seriesSeason: null, listSlugs: [], availableSince: null, createdAt: new Date("2025-01-01"), ...extra,
  });
  const dims = buildDimensions(Array.from({ length: 60 }, () => title({})), 7, NOW);

  it("names what is rare for the person, in order: animation, kind, language, genre", () => {
    assert.equal(neverChipFor(dims, { kind: "MOVIE", originalLanguage: "en", genres: [{ id: 16, name: "Animación" }, { id: 10751, name: "Familia" }] })?.label, "No veo animación");
    assert.equal(neverChipFor(dims, { kind: "SERIES", originalLanguage: "en", genres: [{ id: 35, name: "Comedia" }] })?.label, "No veo series");
    assert.equal(neverChipFor(dims, { kind: "MOVIE", originalLanguage: "ko", genres: [{ id: 35, name: "Comedia" }] })?.label, "No veo cine en coreano");
    assert.equal(neverChipFor(dims, { kind: "MOVIE", originalLanguage: "en", genres: [{ id: 27, name: "Terror" }] })?.label, "No veo terror");
    assert.equal(neverChipFor(dims, { kind: "MOVIE", originalLanguage: "en", genres: [{ id: 35, name: "Comedia" }] }), null);
  });
});
