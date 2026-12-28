import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FilmographyEntry } from "@/lib/person-filmography";
import { directorNext, notOutYet, pickSimilar } from "./ficha-vista-sigue";

const entry = (tmdbId: number, date: string | null, kind: "MOVIE" | "SERIES" = "MOVIE") =>
  ({ tmdbId, kind, name: `E${tmdbId}`, date }) as unknown as FilmographyEntry;

describe("directorNext", () => {
  it("prefers a dated announced film", () => {
    const next = directorNext({ upcoming: [entry(9, null), entry(8, "2027-01-01")], entries: [entry(7, "2020-01-01")] }, 1, new Set());
    assert.deepEqual([next?.entry.tmdbId, next?.upcoming], [8, true]);
  });
  it("falls back to the latest unwatched released movie, never this one", () => {
    const next = directorNext({ upcoming: [], entries: [entry(1, "2023-01-01"), entry(5, "2020-01-01", "SERIES"), entry(6, "2019-01-01")] }, 1, new Set());
    assert.deepEqual([next?.entry.tmdbId, next?.upcoming], [6, false]);
  });
  it("skips the parts of the saga, which the page already shows", () => {
    const films = { upcoming: [entry(3, "2027-12-16")], entries: [entry(2, "2024-02-27"), entry(6, "2019-01-01")] };
    assert.equal(directorNext(films, 1, new Set(), new Set([1, 2, 3]))?.entry.tmdbId, 6);
    assert.equal(directorNext(films, 1, new Set([6]), new Set([1, 2, 3])), null);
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
  it("skips what the page already shows", () => {
    const out = pickSimilar(cands, 1, new Set(), new Set([2, 3, 4, 5, 6]), new Set([2, 4]));
    assert.deepEqual(out.map((c) => c.tmdbId), [3, 5, 6]);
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
