import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { collectionIdOf, parseSaga, sagaDisplayName } from "./saga";
import {
  SAMPLE_ALIEN_COLLECTION,
  SAMPLE_BEFORE_COLLECTION,
  SAMPLE_HANNIBAL_COLLECTION,
} from "./saga-fixtures";

describe("parseSaga", () => {
  it("orders Alien by release date and marks the open film", () => {
    const saga = parseSaga(SAMPLE_ALIEN_COLLECTION, 679);
    assert.ok(saga);
    assert.equal(saga.name, "Alien");
    assert.deepEqual(
      saga.parts.map((part) => [part.part, part.year, part.tmdbId]),
      [
        [1, 1979, 348],
        [2, 1986, 679],
        [3, 1992, 8077],
        [4, 1997, 8078],
        [5, 2024, 945961],
      ],
    );
    assert.equal(saga.currentPart, 2);
    assert.deepEqual(saga.parts.filter((part) => part.current).map((part) => part.tmdbId), [679]);
    assert.equal(saga.parts[0].originalName, "Alien");
  });

  it("keeps Hannibal as TMDB sends it, without filling gaps", () => {
    const saga = parseSaga(SAMPLE_HANNIBAL_COLLECTION, 9740);
    assert.ok(saga);
    assert.equal(saga.name, "Hannibal Lecter");
    assert.deepEqual(saga.parts.map((part) => part.tmdbId), [274, 9740, 9533, 1248]);
    assert.equal(saga.currentPart, 2);
    assert.equal(saga.parts[3].posterPath, null);
    // Same name and original: no «original» line.
    assert.equal(saga.parts[1].originalName, null);
  });

  it("reads the Before trilogy from its first film", () => {
    const saga = parseSaga(SAMPLE_BEFORE_COLLECTION, 76);
    assert.ok(saga);
    assert.equal(saga.name, "Antes del amanecer");
    assert.deepEqual(saga.parts.map((part) => part.name), [
      "Antes del amanecer",
      "Antes del atardecer",
      "Antes de la medianoche",
    ]);
    assert.equal(saga.currentPart, 1);
  });

  it("puts parts without a date last, in TMDB's order", () => {
    const saga = parseSaga(
      {
        id: 1,
        name: "X Collection",
        parts: [
          { id: 3, title: "Tercera", release_date: "" },
          { id: 2, title: "Segunda", release_date: "2020-01-01" },
          { id: 4, title: "Cuarta", release_date: null },
          { id: 1, title: "Primera", release_date: "2010-01-01" },
        ],
      },
      4,
    );
    assert.ok(saga);
    assert.deepEqual(saga.parts.map((part) => part.tmdbId), [1, 2, 3, 4]);
    assert.equal(saga.parts[2].year, null);
    assert.equal(saga.currentPart, 4);
  });

  it("shows nothing for no collection, one film, or a film outside it", () => {
    assert.equal(parseSaga(null, 1), null);
    assert.equal(parseSaga({ id: 0, parts: [] }, 1), null);
    assert.equal(parseSaga({ id: 5, name: "Sola", parts: [{ id: 1, title: "Una", release_date: "2000-01-01" }] }, 1), null);
    assert.equal(parseSaga(SAMPLE_ALIEN_COLLECTION, 999), null);
  });

  it("drops malformed and repeated parts", () => {
    const saga = parseSaga(
      {
        id: 9,
        name: "Y",
        parts: [
          { id: 1, title: "A", release_date: "2000-01-01" },
          { id: 1, title: "A otra vez", release_date: "2000-01-01" },
          { id: null, title: "Sin id" },
          { id: 2, title: "  ", original_title: "" },
          { id: 3, title: "B", release_date: "2001-01-01" },
          { id: 4, title: "Serie", media_type: "tv" },
        ],
      },
      3,
    );
    assert.ok(saga);
    assert.deepEqual(saga.parts.map((part) => part.tmdbId), [1, 3]);
  });
});

describe("sagaDisplayName", () => {
  it("drops TMDB's collection suffix", () => {
    assert.equal(sagaDisplayName("Alien - Colección"), "Alien");
    assert.equal(sagaDisplayName("Hannibal Lecter Collection"), "Hannibal Lecter");
    assert.equal(sagaDisplayName("Colección Toy Story"), "Toy Story");
    assert.equal(sagaDisplayName("Toy Story"), "Toy Story");
    assert.equal(sagaDisplayName(""), "");
  });
});

describe("collectionIdOf", () => {
  it("reads belongs_to_collection", () => {
    assert.equal(collectionIdOf({ id: 8091, name: "Alien" }), 8091);
    assert.equal(collectionIdOf(null), null);
    assert.equal(collectionIdOf({ id: 0 }), null);
  });
});
