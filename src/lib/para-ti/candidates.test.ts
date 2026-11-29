import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { TonightTitle } from "@/lib/tonight/types";
import { antojosFor, newBudget, parseProposals, pickSeedDirectors, pickSeedTitles, resolveProposal, type ListedTitle } from "./candidates";
import { runCandidateFill, type FillDeps } from "./candidates-run";

/** FIL-I64-4 · candidates per person, without TMDB or the database. */

const tone = (laugh: number, fear = 10) => ({ laugh, cry: 10, fear, adrenaline: 10, think: 10, laughKind: null, source: "rules" as const });

let seq = 0;
const libraryTitle = (extra: Partial<TonightTitle> = {}) => {
  seq += 1;
  const title: TonightTitle = {
    id: `l${seq}`,
    name: `Favorita ${seq}`,
    kind: "MOVIE",
    year: 2000,
    runtimeMinutes: 100,
    imdbRating: 7,
    imdbVotes: 1000,
    genres: [{ id: 35, name: "Comedia" }],
    keywords: [],
    people: [{ id: 77, name: "Directora", role: "director" }],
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
  return { title, tmdbId: 1000 + seq, kind: title.kind };
};

const hit = (tmdbId: number, extra: Partial<Omit<ListedTitle, "source" | "seed" | "vein">> = {}) => ({
  tmdbId,
  kind: "MOVIE" as const,
  name: `Hallazgo ${tmdbId}`,
  originalName: null,
  year: 2010,
  posterPath: `/p${tmdbId}.jpg`,
  voteCount: 9000,
  genreIds: [35],
  originalLanguage: "en",
  ...extra,
});

describe("Claude's proposals are checked on TMDB (FIL-I64-4)", () => {
  const hits = [
    { tmdbId: 1, kind: "MOVIE" as const, enName: "Hot Fuzz", originalName: null, year: 2007, posterPath: "/a.jpg" },
    { tmdbId: 2, kind: "MOVIE" as const, enName: "Hot Rod", originalName: null, year: 2007, posterPath: null },
    { tmdbId: 3, kind: "MOVIE" as const, enName: "Amélie", originalName: "Le Fabuleux Destin d'Amélie Poulain", year: 2001, posterPath: "/c.jpg" },
  ];

  it("keeps an exact title (any case, English or original) with the year ±1 and a poster", () => {
    assert.equal(resolveProposal({ title: "hot fuzz", year: 2008, kind: "MOVIE" }, hits)?.tmdbId, 1);
    assert.equal(resolveProposal({ title: "Le fabuleux destin d'Amélie Poulain", year: 2001, kind: "MOVIE" }, hits)?.tmdbId, 3);
  });

  it("drops a near miss, a wrong year, a wrong kind or a posterless match", () => {
    assert.equal(resolveProposal({ title: "Hot Fuzzz", year: 2007, kind: "MOVIE" }, hits), null);
    assert.equal(resolveProposal({ title: "Hot Fuzz", year: 2012, kind: "MOVIE" }, hits), null);
    assert.equal(resolveProposal({ title: "Hot Fuzz", year: 2007, kind: "SERIES" }, hits), null);
    assert.equal(resolveProposal({ title: "Hot Rod", year: 2007, kind: "MOVIE" }, hits), null);
  });

  it("reads Claude's list defensively", () => {
    assert.deepEqual(parseProposals({ titles: [{ title: " Clue ", year: 1985, kind: "MOVIE" }, { title: "", year: 1 }, { title: "X", year: 1999, kind: "anime" }] }), [
      { title: "Clue", year: 1985, kind: "MOVIE" },
    ]);
    assert.deepEqual(parseProposals("nope"), []);
  });
});

describe("seeds and antojos (FIL-I64-4)", () => {
  it("seeds from loved titles and from directors rated 8+ on two or more", () => {
    const library = [libraryTitle({ rating: 9 }), libraryTitle({ rating: 8 }), libraryTitle({ rating: 5, people: [] })];
    assert.equal(pickSeedTitles(library, null).length, 2);
    assert.deepEqual(pickSeedDirectors(library, null).map((director) => director.personId), [77]);
  });

  it("puts a title in every antojo its tone passes, and «joya» when it is little known", () => {
    assert.deepEqual(antojosFor(tone(80), "MOVIE", 900_000), ["reir"]);
    assert.deepEqual(antojosFor(tone(80, 70), "MOVIE", 3000), ["reir", "miedo", "joya"]);
  });
});

const fakeDeps = (over: Partial<FillDeps> = {}) => {
  const materialized: number[] = [];
  const written: Array<{ userId: string; rows: unknown[] }> = [];
  let clock = 0;
  const deps: FillDeps = {
    now: () => clock,
    people: async () => ["u1"],
    library: async () => [libraryTitle({ rating: 9 }), libraryTitle({ rating: 9 })],
    portrait: async () => null,
    blocked: async () => (item) => item.tmdbId === 13 || item.originalLanguage === "ko",
    recommendations: async (tmdbId) => [hit(tmdbId * 10 + 1), hit(13), hit(tmdbId * 10 + 2, { originalLanguage: "ko" })],
    directed: async () => [hit(500), hit(501)],
    materialize: async (item, { allowCreate }) => {
      if (!allowCreate) return null;
      materialized.push(item.tmdbId);
      clock += 1;
      return { catalogId: `c${item.tmdbId}`, created: true, tmdbCalls: 3 };
    },
    found: async (_userId, ids) => ids.map((catalogId) => ({ catalogId, kind: "MOVIE" as const, tone: tone(80), votes: null, never: catalogId === "c501" })),
    write: async (userId, rows) => {
      written.push({ userId, rows: [...rows] });
    },
    ...over,
  };
  return { deps, materialized, written };
};

describe("the nightly fill (FIL-I64-4)", () => {
  it("fills from recommendations and directors with no AI at all, never materializing owned, dismissed or never-list titles", async () => {
    const { deps, materialized, written } = fakeDeps();
    const summary = await runCandidateFill(deps);
    assert.ok(!materialized.includes(13), "owned or dismissed: not materialized");
    assert.ok(!materialized.some((id) => id % 10 === 2 && id > 10_000), "a confirmed never language: not materialized");
    const rows = written[0]!.rows as Array<{ catalogId: string; source: string }>;
    assert.ok(rows.some((row) => row.source === "recs") && rows.some((row) => row.source === "director"));
    assert.ok(!rows.some((row) => row.catalogId === "c501"), "a stored row the never-list hides (keywords) is not written");
    assert.equal(summary.stoppedBy, "done");
  });

  it("stops at the TMDB, new-catalog and time caps", async () => {
    const tmdb = fakeDeps();
    const tmdbBudget = { ...newBudget(0), tmdbCalls: 4 };
    assert.equal((await runCandidateFill(tmdb.deps, tmdbBudget)).stoppedBy, "tmdb");
    assert.ok(tmdb.materialized.length <= 1);

    const catalog = fakeDeps();
    const catalogBudget = { ...newBudget(0), newCatalog: 1 };
    await runCandidateFill(catalog.deps, catalogBudget);
    assert.equal(catalogBudget.newCatalog, 0, "creation stops at the cap (existing rows may still be read)");
    assert.equal(catalog.materialized.length, 1);

    const time = fakeDeps({ people: async () => ["u1", "u2", "u3"] });
    const timeBudget = { ...newBudget(0), deadline: 2 };
    const summary = await runCandidateFill(time.deps, timeBudget);
    assert.equal(summary.stoppedBy, "time");
    assert.ok(summary.people < 3);
  });
});
