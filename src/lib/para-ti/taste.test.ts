import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { STREAMING_PLATFORM_TMDB } from "@/lib/streaming-platforms";
import type { TonightGenre, TonightKeyword, TonightTitle } from "@/lib/tonight/types";
import { DEFAULT_FILTERS, rankParaTi, type ParaTiCandidate, type RankContext } from "./rank";
import { buildParaTiTaste, isAnimationFamily, neverValueOf, paraTiScore } from "./taste";

/** FIL-I64-1 · Para ti stops misreading the person. Synthetic libraries only. */

const NOW = new Date("2026-11-28T12:00:00Z");
const G = {
  comedy: { id: 35, name: "Comedia" },
  drama: { id: 18, name: "Drama" },
  animation: { id: 16, name: "Animación" },
  family: { id: 10751, name: "Familia" },
  horror: { id: 27, name: "Terror" },
  thriller: { id: 53, name: "Suspense" },
  crime: { id: 80, name: "Crimen" },
} satisfies Record<string, TonightGenre>;
const K = {
  satire: { id: 8201, name: "satire" },
  spoof: { id: 9253, name: "spoof" },
  parody: { id: 9755, name: "parody" },
  hilarious: { id: 9716, name: "hilarious" },
  friendship: { id: 6054, name: "friendship" },
  talkingAnimal: { id: 11477, name: "talking animal" },
  anthropomorphism: { id: 179431, name: "anthropomorphism" },
  slasher: { id: 12339, name: "slasher" },
  heist: { id: 10051, name: "heist" },
} satisfies Record<string, TonightKeyword>;

let seq = 0;
const title = (extra: Partial<TonightTitle> = {}): TonightTitle => {
  seq += 1;
  return {
    id: `t${seq}`,
    name: `Título ${seq}`,
    kind: "MOVIE",
    year: 2010 + (seq % 12),
    runtimeMinutes: 100,
    imdbRating: 7,
    imdbVotes: 50_000,
    genres: [G.drama],
    keywords: [],
    people: [{ id: 100_000 + seq, name: `Directora ${seq}`, role: "director" }],
    originalLanguage: "en",
    platform: null,
    flatrate: [],
    availableOnMine: false,
    watchedAt: new Date("2025-06-01T00:00:00Z"),
    rating: 8,
    review: null,
    seriesStatus: null,
    seriesSeason: null,
    listSlugs: [],
    availableSince: null,
    createdAt: new Date("2025-06-01T00:00:00Z"),
    ...extra,
  };
};

const offer = { providerId: STREAMING_PLATFORM_TMDB.NETFLIX.providerIds[0]!, name: "Netflix", logoPath: null, logoUrl: null };

let cseq = 0;
const candidate = (extra: Partial<ParaTiCandidate> = {}): ParaTiCandidate => {
  cseq += 1;
  return {
    catalogId: `c${String(cseq).padStart(4, "0")}`,
    tmdbId: 900_000 + cseq,
    kind: "MOVIE",
    name: `Candidata ${cseq}`,
    year: 2018,
    posterPath: `/p${cseq}.jpg`,
    posterAmbient: null,
    runtimeMinutes: 100,
    imdbRating: 7.2,
    imdbVotes: 80_000,
    rtScore: null,
    voteAverage: 7.2,
    voteCount: 4000,
    poolRank: cseq % 100,
    genres: [G.comedy],
    keywords: [],
    people: [{ id: 200_000 + cseq, name: `Persona ${cseq}`, role: "director" }],
    originalLanguage: "en",
    providers: { link: null, flatrate: [offer], rent: [], buy: [] },
    availableSince: null,
    tone: { laugh: 75, cry: 30, fear: 10, adrenaline: 30, think: 30, laughKind: null, source: "rules" },
    ...extra,
  };
};

const context = (extra: Partial<RankContext> = {}): RankContext => ({
  excluded: new Set(),
  userPlatforms: ["NETFLIX"],
  filters: { ...DEFAULT_FILTERS, onlyMine: false },
  scorer: null,
  seed: "u1:2026-11-28",
  ...extra,
});

const asCard = (c: ParaTiCandidate): TonightTitle =>
  title({
    id: c.catalogId,
    name: c.name,
    kind: c.kind,
    genres: [...c.genres],
    keywords: [...c.keywords],
    people: [...c.people],
    originalLanguage: c.originalLanguage,
    watchedAt: null,
    rating: null,
  });

describe("Para ti taste (FIL-I64-1)", () => {
  it("a title whose only rating is a game answer never yields a reason with «★»", () => {
    const keyword = { id: 777, name: "time loop" };
    const library = [
      ...Array.from({ length: 12 }, (_, index) =>
        title({ rating: index % 2 ? 9 : 6, genres: [G.drama], keywords: [{ id: 500 + index, name: `k${index}` }] }),
      ),
      title({ name: "Respuesta de juego", rating: 8, ratingImplied: true, genres: [G.comedy, G.crime], keywords: [keyword, K.heist] }),
      title({ name: "Respuesta de juego 2", rating: 10, ratingImplied: true, genres: [G.comedy, G.crime], keywords: [keyword] }),
    ];
    const taste = buildParaTiTaste(library, [], NOW);
    assert.ok(taste, "the scorer exists");
    const pool = Array.from({ length: 6 }, () => candidate({ genres: [G.comedy, G.crime], keywords: [keyword, K.heist] }));
    const out = rankParaTi(pool, context({ taste, scorer: taste.scorer }));
    assert.ok(out.length > 0);
    for (const card of out) {
      assert.ok(!(card.reason ?? "").includes("★"), `reason without stars: ${card.reason}`);
    }
    assert.ok(out.some((card) => card.reason?.startsWith("Porque te gustó")), "the game answer is read as «te gustó»");
  });

  it("ranks a Korean series below every English film of equal quality in a 290 + 2 library, as «Fuera de tu zona»", () => {
    const genres = [G.drama, G.comedy, G.thriller, G.crime];
    const library = [
      ...Array.from({ length: 290 }, (_, index) =>
        title({ rating: 5 + (index % 5), genres: [genres[index % 4]!], keywords: [{ id: 600 + (index % 30), name: `k${index % 30}` }] }),
      ),
      title({ kind: "SERIES", rating: 7, genres: [G.drama] }),
      title({ kind: "SERIES", rating: 6, genres: [G.crime] }),
    ];
    const taste = buildParaTiTaste(library, [], NOW);
    assert.ok(taste);
    const korean = candidate({ kind: "SERIES", originalLanguage: "ko", genres: [G.drama, G.crime], keywords: [{ id: 601, name: "k1" }] });
    const english = genres.map((genre, index) =>
      candidate({ genres: [genre], keywords: [{ id: 600 + index, name: `k${index}` }] }),
    );
    const out = rankParaTi([korean, ...english], context({ taste, scorer: taste.scorer }));
    assert.equal(out.at(-1)?.catalogId, korean.catalogId, "the Korean series comes last");
    assert.equal(out.at(-1)?.affinity?.label, "Fuera de tu zona");
    assert.match(out.at(-1)?.reason ?? "", /^Casi no ves/);
  });

  it("deals at most 3 animated films in the first 20 Reír cards for a satire lover with 20 childhood game answers", async () => {
    const library = [
      // Liked live-action comedies: satire, spoof, parody.
      ...Array.from({ length: 70 }, (_, index) =>
        title({
          rating: 8 + (index % 3),
          genres: [G.comedy],
          keywords: [[K.satire, K.spoof, K.parody][index % 3]!, K.hilarious],
        }),
      ),
      // Childhood animated films marked «me gustó» in a game, undated.
      ...Array.from({ length: 20 }, () =>
        title({
          rating: 8,
          ratingImplied: true,
          watchedUndated: true,
          genres: [G.animation, G.comedy, G.family],
          keywords: [K.talkingAnimal, K.friendship],
        }),
      ),
      // The rest of a heavy history.
      ...Array.from({ length: 80 }, (_, index) => title({ rating: 6 + (index % 4), genres: [index % 2 ? G.drama : G.thriller] })),
    ];
    const taste = buildParaTiTaste(library, [], NOW);
    assert.ok(taste);
    const animated = Array.from({ length: 40 }, () =>
      candidate({ genres: [G.animation, G.comedy, G.family], keywords: [K.talkingAnimal, K.friendship, K.anthropomorphism] }),
    );
    const live = Array.from({ length: 40 }, (_, index) =>
      candidate({ genres: [G.comedy], keywords: index % 3 === 0 ? [K.satire] : [K.friendship] }),
    );
    const out = rankParaTi([...animated, ...live], context({ taste, scorer: taste.scorer, toneAxis: "laugh", limit: 20 }));
    const animatedIds = new Set(animated.map((item) => item.catalogId));
    const count = out.filter((card) => animatedIds.has(card.catalogId)).length;
    assert.ok(count <= 3, `animated in the first 20: ${count}`);
    // The plain scorer (game answers as stars, no mood profile) is what dealt the animated deck.
    const { buildAffinityScorer } = await import("@/lib/tonight/affinity");
    const plain = buildAffinityScorer(library, [], NOW)!;
    const before = rankParaTi([...animated, ...live], context({ scorer: plain, toneAxis: "laugh", limit: 20 }));
    assert.ok(before.filter((card) => animatedIds.has(card.catalogId)).length > 3, "the case reproduces with the plain scorer");
  });

  it("saved titles move the ranking toward their kind", () => {
    const base = Array.from({ length: 12 }, (_, index) => title({ rating: 6 + (index % 4), genres: [G.drama] }));
    const saves = Array.from({ length: 15 }, () =>
      title({ watchedAt: null, rating: null, genres: [G.horror], keywords: [K.slasher] }),
    );
    const horror = candidate({ genres: [G.horror], keywords: [K.slasher] });
    const without = buildParaTiTaste(base, [], NOW)!;
    const withSaves = buildParaTiTaste([...base, ...saves], [], NOW)!;
    const before = paraTiScore(without, asCard(horror), null).normalized;
    const after = paraTiScore(withSaves, asCard(horror), null).normalized;
    assert.ok(after > before, `saves raise a horror film: ${before} → ${after}`);
  });

  it("a library under 20 titles gets no never-watched penalty", () => {
    const library = Array.from({ length: 15 }, (_, index) => title({ rating: 6 + (index % 4), genres: [G.drama] }));
    const taste = buildParaTiTaste(library, [], NOW)!;
    const korean = asCard(candidate({ kind: "SERIES", originalLanguage: "ko", genres: [G.drama] }));
    assert.equal(neverValueOf(taste.dims, korean), null);
    assert.equal(paraTiScore(taste, korean, null).never, null);
  });

  it("knows animation for the family as its own dimension", () => {
    assert.equal(isAnimationFamily({ genres: [G.animation, G.family] }), true);
    assert.equal(isAnimationFamily({ genres: [G.animation] }), false);
    assert.equal(isAnimationFamily({ genres: [{ id: 10762, name: "Kids" }] }), true);
  });
});
