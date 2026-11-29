import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { TonightTitle } from "@/lib/tonight/types";
import {
  isNeverShown,
  matchesEntry,
  parseNeverList,
  removeEntry,
  upsertEntry,
  validEntry,
  type NeverEntry,
} from "./never-list";
import { buildRulesPortrait, proposeNever } from "./rules-portrait";

const NOW = new Date("2026-11-28T12:00:00Z");

describe("«Nunca me muestres» (FIL-I64-2)", () => {
  const korean = { kind: "SERIES" as const, originalLanguage: "ko", genres: [{ id: 18 }], keywords: [] };
  const hero = { kind: "MOVIE" as const, originalLanguage: "en", genres: [{ id: 28 }], keywords: [{ id: 9715 }] };
  const cartoon = { kind: "MOVIE" as const, originalLanguage: "en", genres: [{ id: 16 }, { id: 10751 }], keywords: [] };

  it("matches each entry type", () => {
    assert.ok(matchesEntry({ type: "kind", value: "SERIES" }, korean));
    assert.ok(matchesEntry({ type: "lang", value: "ko" }, korean));
    assert.ok(matchesEntry({ type: "genre", value: "18" }, korean));
    assert.ok(matchesEntry({ type: "animation-family", value: "1" }, cartoon));
    assert.ok(!matchesEntry({ type: "animation-family", value: "1" }, korean));
    assert.ok(matchesEntry({ type: "group", value: "superheroes" }, hero));
    assert.ok(!matchesEntry({ type: "group", value: "superheroes" }, cartoon));
  });

  it("only confirmed entries hide a title", () => {
    const list: NeverEntry[] = [
      { type: "lang", value: "ko", source: "filmia", state: "proposed", at: NOW.toISOString() },
      { type: "animation-family", value: "1", source: "person", state: "rejected", at: NOW.toISOString() },
    ];
    assert.equal(isNeverShown(list, korean), false);
    assert.equal(isNeverShown(list, cartoon), false);
    const confirmed = upsertEntry(list, { type: "lang", value: "ko", source: "person", state: "confirmed" }, NOW);
    assert.equal(isNeverShown(confirmed, korean), true);
  });

  it("a rejected or person entry is never overwritten by a Filmia proposal", () => {
    const rejected = removeEntry([], { type: "lang", value: "ko" }, NOW);
    assert.equal(rejected[0]?.state, "rejected");
    const again = upsertEntry(rejected, { type: "lang", value: "ko", source: "filmia", state: "proposed" }, NOW);
    assert.equal(again[0]?.state, "rejected");
    const person = upsertEntry([], { type: "kind", value: "SERIES", source: "person", state: "confirmed" }, NOW);
    assert.equal(upsertEntry(person, { type: "kind", value: "SERIES", source: "filmia", state: "proposed" }, NOW)[0]?.state, "confirmed");
  });

  it("refuses made-up entries and drops broken stored ones", () => {
    assert.equal(validEntry("lang", "korean"), null);
    assert.equal(validEntry("kind", "ANIME"), null);
    assert.equal(validEntry("group", "villains"), null);
    assert.equal(validEntry("bogus", "1"), null);
    assert.deepEqual(validEntry("animation-family", "whatever"), { type: "animation-family", value: "1" });
    assert.equal(parseNeverList([{ type: "lang", value: "ko" }, { type: "lang", value: "ko" }, "x", null]).length, 1);
  });
});

let seq = 0;
const t = (extra: Partial<TonightTitle> = {}): TonightTitle => {
  seq += 1;
  return {
    id: `g${seq}`,
    name: `Título ${seq}`,
    kind: "MOVIE",
    year: 1995 + (seq % 20),
    runtimeMinutes: 100,
    imdbRating: 7,
    imdbVotes: 1000,
    genres: [{ id: 35, name: "Comedia" }],
    keywords: [],
    people: [{ id: 525, name: "Directora Uno", role: "director" }],
    originalLanguage: "en",
    platform: null,
    flatrate: [],
    availableOnMine: false,
    watchedAt: new Date("2025-01-01"),
    rating: 9,
    review: null,
    seriesStatus: null,
    seriesSeason: null,
    listSlugs: [],
    availableSince: null,
    createdAt: new Date("2025-01-01"),
    ...extra,
  };
};

describe("«Tu gusto» from rules (FIL-I64-2)", () => {
  const heavy = [
    ...Array.from({ length: 110 }, () => t()),
    ...Array.from({ length: 6 }, () => t({ watchedAt: null, rating: null, genres: [{ id: 27, name: "Terror" }] })),
    t({ genres: [{ id: 27, name: "Terror" }], rating: 6 }),
  ];

  it("proposes what a long history (almost) never holds, never what it has", () => {
    const proposals = proposeNever(heavy).map((entry) => `${entry.type}:${entry.value}`);
    assert.ok(proposals.includes("kind:SERIES"));
    assert.ok(proposals.includes("lang:ko"));
    assert.ok(proposals.filter((key) => key.startsWith("lang:")).length <= 2, "at most two languages");
    assert.ok(proposals.includes("animation-family:1"));
    assert.ok(!proposals.includes("lang:en"));
    assert.ok(!proposals.includes("kind:MOVIE"));
    assert.deepEqual(proposeNever(heavy.slice(0, 40)), [], "no proposals under 100 titles");
  });

  it("builds the three groups with evidence, and leaves out what the person corrected or rejected", () => {
    const view = buildRulesPortrait({ library: heavy, neverList: [], corrections: [] });
    assert.ok(view.tuyo.some((line) => line.key === "dir:525" && /4\.5★/.test(line.evidence)));
    assert.ok(view.explorar.some((line) => line.key === "explore:genre:27" && /Guardaste 6 y viste 1/.test(line.evidence)));
    assert.ok(view.nunca.some((line) => line.key === "lang:ko" && line.state === "proposed"));

    const corrected = buildRulesPortrait({
      library: heavy,
      neverList: [{ type: "lang", value: "ko", source: "person", state: "rejected", at: NOW.toISOString() }],
      corrections: [{ section: "tuyo", key: "dir:525", at: NOW.toISOString() }],
    });
    assert.ok(!corrected.tuyo.some((line) => line.key === "dir:525"));
    assert.ok(!corrected.nunca.some((line) => line.key === "lang:ko"));
  });

  it("never calls a game answer stars", () => {
    const games = Array.from({ length: 30 }, () => t({ rating: 10, ratingImplied: true, people: [{ id: 77, name: "Otra", role: "director" }] }));
    const view = buildRulesPortrait({ library: games, neverList: [], corrections: [] });
    assert.ok(!view.tuyo.some((line) => line.key === "dir:77"), "a director known only from games gets no star average");
    for (const line of view.tuyo) assert.ok(!line.evidence.includes("★") || !line.key.startsWith("dir:77"));
  });
});
