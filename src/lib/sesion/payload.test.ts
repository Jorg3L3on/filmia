import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TRAIT_COUNT } from "@/lib/adn/traits";
import { decodeTraits, encodeTraits, packCandidates, parseTitleKey, titleKey, unpackCandidates } from "@/lib/sesion/payload";
import type { SessionCandidate } from "@/lib/sesion/engine";

describe("Session payload (FIL-I65-4)", () => {
  it("encodes traits in one JSON-safe character each, within one point", () => {
    const traits = Array.from({ length: TRAIT_COUNT }, (_, at) => (at * 37) % 101);
    const text = encodeTraits(traits);
    assert.equal(text.length, TRAIT_COUNT);
    assert.equal(JSON.stringify(text), `"${text}"`);
    decodeTraits(text)!.forEach((value, at) => assert.ok(Math.abs(value - traits[at]!) <= 1));
    assert.equal(decodeTraits(encodeTraits(null)), null);
  });

  it("keys titles by kind and TMDB id", () => {
    assert.equal(titleKey("MOVIE", 603), "M603");
    assert.deepEqual(parseTitleKey("S1396"), { kind: "SERIES", tmdbId: 1396 });
    assert.equal(parseTitleKey("X1"), null);
    assert.equal(parseTitleKey("M"), null);
  });

  it("round-trips candidates", () => {
    const candidate: SessionCandidate = {
      id: "abc", tmdbId: 5, kind: "SERIES", name: "Una «serie»", year: 2001, runtimeMinutes: null, posterPath: "/p.jpg", posterAmbient: "1 2 3",
      imdbRating: 7.5, rtScore: 90, platform: "MAX", onMine: true, saved: false, recent: true, known: 4.21, traits: Array.from({ length: TRAIT_COUNT }, () => 50), base: 1.234,
    };
    const [back] = unpackCandidates(JSON.parse(JSON.stringify(packCandidates([candidate]))));
    assert.deepEqual({ ...back, traits: null }, { ...candidate, id: "S5", posterAmbient: null, traits: null });
    assert.ok(back!.traits!.every((value) => Math.abs(value - 50) <= 1));
  });
});
