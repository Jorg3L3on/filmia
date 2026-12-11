import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { catalogEnrichmentPatch, catalogTitlePatch, onlyMissingFields } from "@/lib/catalog-enrich-core";
import type { TitleMetadata } from "@/lib/metadata";

const full: TitleMetadata = {
  tmdbId: 389,
  name: "12 Hombres en Pugna",
  originalName: "12 Angry Men",
  alternateNames: ["12 Angry Men"],
  year: 1957,
  posterPath: "/poster.jpg",
  backdropPath: "/back.jpg",
  runtimeMinutes: 97,
  revenueUsd: 4_360_000,
  budgetUsd: 1_200_000,
  imdbId: "tt0050083",
  imdbRating: 9,
  imdbVotes: 900000,
  awards: "Nominated for 3 Oscars.",
  rtScore: 100,
  metascore: 97,
  overview: "Un jurado…",
  tmdbGenres: [{ id: 18, name: "Drama" }],
  tmdbKeywords: [{ id: 1, name: "jury" }],
  tmdbPeople: [{ id: 2, name: "Sidney Lumet", role: "director" }],
  originalLanguage: "en",
};

describe("catalog-enrich-core/catalogEnrichmentPatch", () => {
  it("writes everything a complete lookup returned", () => {
    const patch = catalogEnrichmentPatch(full, { posterAmbient: "10 20 30" });
    assert.equal(patch.imdbRating, 9);
    assert.equal(patch.awards, "Nominated for 3 Oscars.");
    assert.equal(patch.posterAmbient, "10 20 30");
    assert.equal(patch.revenueUsd, 4_360_000);
    assert.equal(patch.budgetUsd, 1_200_000);
    assert.deepEqual(patch.tmdbGenres, [{ id: 18, name: "Drama" }]);
    assert.equal(patch.name, "12 Hombres en Pugna");
    assert.equal(patch.originalName, "12 Angry Men");
    assert.deepEqual(patch.alternateNames, ["12 Angry Men"]);
  });

  it("stores the title fields and leaves an empty search list alone (FIL-I48-1)", () => {
    const patch = catalogTitlePatch({
      name: "Intensa-Mente",
      originalName: "Inside Out",
      alternateNames: [],
    });
    assert.equal(patch.name, "Intensa-Mente");
    assert.equal(patch.originalName, "Inside Out");
    assert.equal("alternateNames" in patch, false);
  });

  it("never blanks OMDb data when OMDb returned nothing (dead key, rate limit)", () => {
    const patch = catalogEnrichmentPatch({ ...full, imdbRating: null, imdbVotes: null, awards: null });
    assert.equal("imdbRating" in patch, false);
    assert.equal("imdbVotes" in patch, false);
    assert.equal("awards" in patch, false);
    assert.equal(patch.imdbId, "tt0050083");
  });

  it("writes critic scores that came back and never blanks stored ones (FIL-I36)", () => {
    const patch = catalogEnrichmentPatch(full);
    assert.equal(patch.rtScore, 100);
    assert.equal(patch.metascore, 97);

    const missing = catalogEnrichmentPatch({ ...full, rtScore: null, metascore: undefined });
    assert.equal("rtScore" in missing, false);
    assert.equal("metascore" in missing, false);
  });

  it("keeps a 0 % Tomatometer but drops out-of-range scores", () => {
    const patch = catalogEnrichmentPatch({ ...full, rtScore: 0, metascore: 140 });
    assert.equal(patch.rtScore, 0);
    assert.equal("metascore" in patch, false);
  });

  it("drops empty strings, zeros and empty lists instead of writing them", () => {
    const patch = catalogEnrichmentPatch({
      ...full,
      overview: "  ",
      runtimeMinutes: 0,
      tmdbKeywords: [],
      posterPath: null,
      name: "",
    });
    for (const key of ["overview", "runtimeMinutes", "tmdbKeywords", "posterPath", "name", "posterAmbient"]) {
      assert.equal(key in patch, false, `${key} should be left alone`);
    }
  });
});

describe("catalog-enrich-core/onlyMissingFields", () => {
  it("fills empty columns and leaves stored ones alone", () => {
    const patch = catalogEnrichmentPatch(full);
    const kept = onlyMissingFields(patch, {
      name: "Doce hombres en pugna",
      posterPath: "https://upload.wikimedia.org/poster.jpg",
      imdbRating: 8.9,
      imdbId: null,
      overview: "",
      tmdbKeywords: [],
    });
    assert.equal("name" in kept, false);
    assert.equal("posterPath" in kept, false);
    assert.equal("imdbRating" in kept, false);
    assert.equal(kept.imdbId, "tt0050083");
    assert.equal(kept.overview, "Un jurado…");
    assert.deepEqual(kept.tmdbKeywords, [{ id: 1, name: "jury" }]);
  });
});
