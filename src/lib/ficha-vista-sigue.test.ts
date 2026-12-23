import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Saga } from "@/lib/saga";
import type { FilmographyEntry } from "@/lib/person-filmography";
import { directorNext, nextSagaPart, notOutYet, pickSimilar } from "./ficha-vista-sigue";

const part = (tmdbId: number, n: number, current = false) => ({
  tmdbId, name: `P${n}`, originalName: null, releaseDate: null, year: 2000 + n, posterPath: null, part: n, current,
});
const saga = (currentPart: number): Saga => ({
  collectionId: 1, name: "S", currentPart, parts: [part(1, 1, currentPart === 1), part(2, 2, currentPart === 2), part(3, 3, currentPart === 3)],
});
const entry = (tmdbId: number, date: string | null, kind: "MOVIE" | "SERIES" = "MOVIE") =>
  ({ tmdbId, kind, name: `E${tmdbId}`, date }) as unknown as FilmographyEntry;

describe("nextSagaPart", () => {
  it("is the first later part not watched", () => {
    assert.equal(nextSagaPart(saga(1), new Set([2]))?.tmdbId, 3);
    assert.equal(nextSagaPart(saga(1), new Set())?.tmdbId, 2);
  });
  it("is null with no saga or no later part", () => {
    assert.equal(nextSagaPart(null, new Set()), null);
    assert.equal(nextSagaPart(saga(3), new Set()), null);
  });
});

describe("directorNext", () => {
  it("prefers a dated announced film", () => {
    const next = directorNext({ upcoming: [entry(9, null), entry(8, "2027-01-01")], entries: [entry(7, "2020-01-01")] }, 1, new Set());
    assert.deepEqual([next?.entry.tmdbId, next?.upcoming], [8, true]);
  });
  it("falls back to the latest unwatched released movie, never this one", () => {
    const next = directorNext({ upcoming: [], entries: [entry(1, "2023-01-01"), entry(5, "2020-01-01", "SERIES"), entry(6, "2019-01-01")] }, 1, new Set());
    assert.deepEqual([next?.entry.tmdbId, next?.upcoming], [6, false]);
  });
  it("is null with nothing", () => {
    assert.equal(directorNext(null, 1, new Set()), null);
    assert.equal(directorNext({ upcoming: [], entries: [entry(1, null)] }, 1, new Set()), null);
  });
});

describe("pickSimilar", () => {
  const cands = [1, 2, 3, 4, 5, 6, 2].map((tmdbId) => ({ tmdbId }));
  it("takes three on my platforms, skipping watched, this film and repeats", () => {
    const out = pickSimilar(cands, 1, new Set([3]), new Set([1, 2, 3, 4, 5, 6]));
    assert.deepEqual(out.map((c) => c.tmdbId), [2, 4, 5]);
  });
  it("gives fewer, or none, when platforms hold fewer", () => {
    assert.deepEqual(pickSimilar(cands, 1, new Set(), new Set([6])).map((c) => c.tmdbId), [6]);
    assert.deepEqual(pickSimilar(cands, 1, new Set(), new Set()), []);
  });
});

describe("notOutYet", () => {
  it("is true only for a later date", () => {
    assert.equal(notOutYet("2027-01-01", "2026-12-23"), true);
    assert.equal(notOutYet("2026-12-23", "2026-12-23"), false);
    assert.equal(notOutYet(null, "2026-12-23"), false);
  });
});
