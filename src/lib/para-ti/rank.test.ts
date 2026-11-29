import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Platform } from "@/db/schema";
import { STREAMING_PLATFORM_TMDB } from "@/lib/streaming-platforms";
import {
  DEFAULT_FILTERS,
  ERAS,
  countFilterOptions,
  relaxations,
  dailySeed,
  filtersToParams,
  parseFilters,
  qualityOf,
  rankParaTi,
  type ParaTiCandidate,
  type RankContext,
} from "./rank";
import { buildShelves, pickAnchor, SHELF_MIN, type AnchorCandidate } from "./shelves";

const offer = (platform: Platform) => ({
  providerId: STREAMING_PLATFORM_TMDB[platform].providerIds[0]!,
  name: platform,
  logoPath: null,
  logoUrl: null,
});

let seq = 0;
const film = (extra: Partial<ParaTiCandidate> = {}): ParaTiCandidate => {
  seq += 1;
  return {
    catalogId: `c${String(seq).padStart(4, "0")}`,
    tmdbId: seq,
    kind: "MOVIE",
    name: `Película ${seq}`,
    year: 2015,
    posterPath: `/p${seq}.jpg`,
    posterAmbient: null,
    runtimeMinutes: 100,
    imdbRating: null,
    imdbVotes: null,
    rtScore: null,
    voteAverage: 7,
    voteCount: 800,
    poolRank: seq % 100,
    genres: [{ id: 35, name: "Comedia" }],
    keywords: [],
    people: [],
    originalLanguage: "es",
    providers: { link: null, flatrate: [offer("NETFLIX")], rent: [], buy: [] },
    availableSince: null,
    tone: { laugh: 70, cry: 50, fear: 60, adrenaline: 60, think: 50, laughKind: "ingeniosa", source: "rules" },
    ...extra,
  };
};

const context = (extra: Partial<RankContext> = {}): RankContext => ({
  excluded: new Set(),
  userPlatforms: ["NETFLIX"],
  filters: DEFAULT_FILTERS,
  scorer: null,
  seed: "u1:2026-11-17",
  ...extra,
});

describe("rankParaTi (FIL-I60-3)", () => {
  it("leaves out excluded titles (owned or dismissed) and posterless ones", () => {
    const [watched, queued, dropped, dismissed, free] = [film(), film(), film(), film(), film()];
    const noPoster = film({ posterPath: null });
    const out = rankParaTi([watched!, queued!, dropped!, dismissed!, free!, noPoster], context({
      excluded: new Set([watched!.catalogId, queued!.catalogId, dropped!.catalogId, dismissed!.catalogId]),
    }));
    assert.deepEqual(out.map((title) => title.catalogId), [free!.catalogId]);
  });

  it("with «Solo mis plataformas» keeps only titles on the user's platforms; off, shows the rest", () => {
    const mine = film();
    const elsewhere = film({ providers: { link: null, flatrate: [offer("DISNEY")], rent: [], buy: [] } });
    const unknown = film({ providers: null });
    const on = rankParaTi([mine, elsewhere, unknown], context());
    assert.deepEqual(on.map((title) => title.catalogId), [mine.catalogId]);
    assert.equal(on[0]?.platform, "NETFLIX");
    const off = rankParaTi([mine, elsewhere, unknown], context({ filters: { ...DEFAULT_FILTERS, onlyMine: false } }));
    assert.equal(off.length, 3);
    // No platforms saved: the switch cannot apply, everything shows.
    assert.equal(rankParaTi([mine, elsewhere], context({ userPlatforms: [] })).length, 2);
  });

  it("narrows by kind, era and runtime, and the filters combine", () => {
    const movie90s = film({ year: 1994, runtimeMinutes: 88 });
    const movie2010s = film({ year: 2012, runtimeMinutes: 130 });
    const series2020s = film({ kind: "SERIES", year: 2021, runtimeMinutes: 45 });
    const unknownRuntime = film({ year: 1996, runtimeMinutes: null });
    const all = [movie90s, movie2010s, series2020s, unknownRuntime];
    const ids = (filters: Partial<typeof DEFAULT_FILTERS>) =>
      rankParaTi(all, context({ filters: { ...DEFAULT_FILTERS, ...filters } })).map((title) => title.catalogId).sort();
    assert.deepEqual(ids({ kind: "SERIES" }), [series2020s.catalogId]);
    assert.deepEqual(ids({ kind: "MOVIE" }), [movie90s, movie2010s, unknownRuntime].map((f) => f.catalogId).sort());
    assert.deepEqual(ids({ era: "1990s" }), [movie90s.catalogId, unknownRuntime.catalogId].sort());
    assert.deepEqual(ids({ maxRuntime: 90 }), [movie90s.catalogId, series2020s.catalogId].sort());
    assert.deepEqual(ids({ era: "1990s", maxRuntime: 90 }), [movie90s.catalogId]);
    assert.deepEqual(ids({ kind: "SERIES", era: "1990s" }), []);
  });

  it("returns the same order for the same input, and quality leads at cold start", () => {
    const pool = Array.from({ length: 30 }, (_, index) => film({ voteAverage: 5.5 + (index % 10) * 0.4, voteCount: 2000 }));
    const first = rankParaTi(pool, context());
    const second = rankParaTi([...pool].reverse(), context());
    assert.deepEqual(first.map((title) => title.catalogId), second.map((title) => title.catalogId));
    assert.ok(first.every((title) => title.affinity === null), "cold start shows no affinity level");
    const quality = first.map((title) => pool.find((item) => item.catalogId === title.catalogId)!.voteAverage!);
    assert.ok(quality[0]! >= quality[quality.length - 1]!, "best rated first");
  });

  it("moves a little from one day to the next", () => {
    const pool = Array.from({ length: 30 }, () => film({ voteAverage: 7, voteCount: 2000 }));
    const today = rankParaTi(pool, context({ seed: dailySeed("u1", new Date("2026-11-17T18:00:00Z")) }));
    const tomorrow = rankParaTi(pool, context({ seed: dailySeed("u1", new Date("2026-11-18T18:00:00Z")) }));
    assert.notDeepEqual(today.map((t) => t.catalogId), tomorrow.map((t) => t.catalogId));
  });

  it("rates quality from IMDb when solid, else TMDB shrunk by votes", () => {
    assert.ok(qualityOf({ imdbRating: 8.5, imdbVotes: 50_000, voteAverage: 6, voteCount: 10 }) > 0.8);
    assert.ok(qualityOf({ imdbRating: null, imdbVotes: null, voteAverage: 9, voteCount: 5 }) < 0.4);
  });

  it("reads and writes its filters from the URL", () => {
    const filters = parseFilters({ tipo: "serie", epoca: "1990s", duracion: "90", todas: "1" });
    assert.deepEqual(filters, { kind: "SERIES", era: "1990s", maxRuntime: 90, onlyMine: false, vein: null });
    assert.deepEqual(filtersToParams(filters), { tipo: "serie", epoca: "1990s", duracion: "90", todas: "1" });
    assert.deepEqual(parseFilters({ tipo: "x", epoca: "1880s", duracion: "77" }), DEFAULT_FILTERS);
    assert.deepEqual(filtersToParams(DEFAULT_FILTERS), {});
    // «Más de …» (FIL-I64-4): one vein of the person's taste, a slug only.
    assert.equal(parseFilters({ vena: "parodia-sin-freno" }).vein, "parodia-sin-freno");
    assert.equal(parseFilters({ vena: "<script>" }).vein, null);
    assert.deepEqual(filtersToParams({ ...DEFAULT_FILTERS, vein: "parodia" }), { vena: "parodia" });
  });
});

describe("Para ti shelves (FIL-I60-3)", () => {
  const now = new Date("2026-11-17T18:00:00Z");

  it("at cold start shows «Lo mejor valorado» instead of «Porque te gustó…», and omits thin shelves", () => {
    const pool = Array.from({ length: 12 }, () => film());
    const joyas = [film(), film()]; // fewer than SHELF_MIN
    const arrivals = Array.from({ length: 5 }, (_, index) => film({ availableSince: new Date(now.getTime() - index * 86_400_000) }));
    const shelves = buildShelves({ pool, joyas, arrivals, anchor: null, related: new Set(), now }, context());
    assert.deepEqual(shelves.map((shelf) => shelf.id), ["mejor", "nuevo"]);
    assert.equal(shelves[0]?.title, "Lo mejor valorado");
    assert.ok(shelves.every((shelf) => shelf.titles.length >= SHELF_MIN));
    // Newest arrival first.
    assert.equal(shelves[1]?.titles[0]?.catalogId, arrivals[0]?.catalogId);
  });

  it("«Nuevo en tus plataformas» keeps the last 90 days and the user's platforms only", () => {
    const old = film({ availableSince: new Date(now.getTime() - 200 * 86_400_000) });
    const elsewhere = film({
      availableSince: now,
      providers: { link: null, flatrate: [offer("DISNEY")], rent: [], buy: [] },
    });
    const fresh = Array.from({ length: 4 }, () => film({ availableSince: now }));
    const shelves = buildShelves(
      { pool: [], joyas: [], arrivals: [old, elsewhere, ...fresh], anchor: null, related: new Set(), now },
      context({ filters: { ...DEFAULT_FILTERS, onlyMine: false } }),
    );
    const nuevo = shelves.find((shelf) => shelf.id === "nuevo");
    assert.equal(nuevo?.titles.length, 4);
    assert.ok(!nuevo?.titles.some((title) => title.catalogId === old.catalogId || title.catalogId === elsewhere.catalogId));
  });

  it("picks the day's anchor among the best-rated watched titles, the same all day", () => {
    const title = (name: string, rating: number | null, watched = true) => ({
      tmdbId: seq++,
      kind: "MOVIE" as const,
      title: {
        id: name,
        name,
        kind: "MOVIE" as const,
        year: 2010,
        runtimeMinutes: null,
        imdbRating: null,
        imdbVotes: null,
        genres: [],
        keywords: [],
        people: [],
        originalLanguage: null,
        platform: null,
        flatrate: [],
        availableOnMine: false,
        watchedAt: watched ? new Date("2026-01-01") : null,
        rating,
        review: null,
        seriesStatus: null,
        seriesSeason: null,
        listSlugs: [],
        availableSince: null,
        createdAt: new Date(0),
      },
    }) satisfies AnchorCandidate;
    const library = [title("Baja", 6), title("Alta", 9.5), title("Sin ver", 10, false)];
    assert.equal(pickAnchor(library, "u1:2026-11-17")?.title.name, "Alta");
    assert.equal(pickAnchor([title("Baja", 5)], "u1:2026-11-17"), null);
    const many = Array.from({ length: 8 }, (_, index) => title(`T${index}`, 8 + (index % 3)));
    assert.equal(pickAnchor(many, "u1:2026-11-17")?.title.name, pickAnchor(many, "u1:2026-11-17")?.title.name);
  });
});

describe("countFilterOptions (FIL-I61-1)", () => {
  const pool = [
    film({ kind: "MOVIE", year: 1994, runtimeMinutes: 85 }),
    film({ kind: "MOVIE", year: 1998, runtimeMinutes: 130 }),
    film({ kind: "MOVIE", year: 2012, runtimeMinutes: 110, providers: null }),
    film({ kind: "SERIES", year: 2021, runtimeMinutes: 45 }),
    film({ kind: "SERIES", year: 1995, runtimeMinutes: null }),
    film({ kind: "MOVIE", year: 2023, runtimeMinutes: 95, posterPath: null }),
  ];
  const owned = film({ kind: "MOVIE", year: 1996, runtimeMinutes: 80 });
  const base = context({ excluded: new Set([owned.catalogId]), limit: 1000 });
  const ranked = (filters: RankContext["filters"]) => rankParaTi([...pool, owned], { ...base, filters }).length;

  it("matches the ranked count for every option of every facet, holding the others", () => {
    for (const current of [DEFAULT_FILTERS, { ...DEFAULT_FILTERS, kind: "MOVIE" as const, era: "1990s" as const }]) {
      const counts = countFilterOptions([...pool, owned], { ...base, filters: current });
      assert.equal(counts.total, ranked(current));
      assert.equal(counts.kind.all, ranked({ ...current, kind: null }));
      assert.equal(counts.kind.MOVIE, ranked({ ...current, kind: "MOVIE" }));
      assert.equal(counts.kind.SERIES, ranked({ ...current, kind: "SERIES" }));
      assert.equal(counts.era.all, ranked({ ...current, era: null }));
      for (const era of ERAS) assert.equal(counts.era[era.id], ranked({ ...current, era: era.id }));
      assert.equal(counts.runtime.all, ranked({ ...current, maxRuntime: null }));
      assert.equal(counts.runtime[90], ranked({ ...current, maxRuntime: 90 }));
      assert.equal(counts.runtime[120], ranked({ ...current, maxRuntime: 120 }));
      assert.equal(counts.onlyMine.on, ranked({ ...current, onlyMine: true }));
      assert.equal(counts.onlyMine.off, ranked({ ...current, onlyMine: false }));
    }
  });

  it("leaves out owned titles and titles without a poster", () => {
    const counts = countFilterOptions([...pool, owned], { ...base, filters: { ...DEFAULT_FILTERS, onlyMine: false } });
    assert.equal(counts.total, 5);
    assert.equal(counts.era["1990s"], 3);
  });
});

describe("relaxations (FIL-I61-3)", () => {
  const counts = {
    total: 1,
    kind: { all: 21, MOVIE: 1, SERIES: 20 },
    era: { all: 35, "2020s": 16, "2010s": 8, "2000s": 10, "1990s": 1, clasicos: 0 },
    runtime: { all: 1, 90: 0, 120: 1 },
    onlyMine: { on: 1, off: 13 },
  };
  const narrow = { kind: "MOVIE" as const, era: "1990s" as const, maxRuntime: null, onlyMine: true };

  it("offers each active filter with the titles it adds, best first, skipping zero gains", () => {
    const options = relaxations(narrow, counts, false);
    assert.deepEqual(
      options.map((option) => [option.key, option.gain]),
      [
        ["era", 34],
        ["kind", 20],
        ["mine", 12],
      ],
    );
    assert.equal(options[0]!.filters.era, null);
    assert.equal(options[0]!.filters.kind, "MOVIE");
  });

  it("never offers «todas las plataformas» to someone without platforms", () => {
    assert.ok(!relaxations(narrow, counts, true).some((option) => option.key === "mine"));
  });
});

describe("tone gate (FIL-I62-1)", () => {
  const tone = (laugh: number) => ({ laugh, cry: 10, fear: 5, adrenaline: 20, think: 20, laughKind: null, source: "rules" as const });
  const funny = film({ tone: tone(80) });
  const drama = film({ tone: tone(25) });
  const pleasant = film({ tone: tone(55) });

  it("drops titles under the mood's bar in a toned antojo and ranks by how funny", () => {
    const titles = rankParaTi([drama, pleasant, funny], context({ toneAxis: "laugh" }));
    assert.deepEqual(titles.map((title) => title.catalogId), [funny.catalogId, pleasant.catalogId]);
    const counts = countFilterOptions([drama, pleasant, funny], context({ toneAxis: "laugh" }));
    assert.equal(counts.total, 2);
  });

  it("leaves antojos that are not a feeling (reciente, corta, joya) as they were", () => {
    const titles = rankParaTi([drama, pleasant, funny], context({ toneAxis: null }));
    assert.equal(titles.length, 3);
  });
});
