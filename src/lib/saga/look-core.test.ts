import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSaga } from "./index";
import {
  SAMPLE_ALIEN_COLLECTION,
  SAMPLE_BEFORE_COLLECTION,
  SAMPLE_BEFORE_DOTS_COLLECTION,
} from "./fixtures";
import { sagaProgressFrom } from "./progress-core";
import { sagaCleanName, sagaLogoChip, sagaNextPart, sagaShortPlatformName, sagaSpanLine } from "./look-core";

const before = parseSaga(SAMPLE_BEFORE_DOTS_COLLECTION, 76)!;
const alien = parseSaga(SAMPLE_ALIEN_COLLECTION, 8077)!;

describe("sagaCleanName", () => {
  it("uses part 1's title when TMDB's name trails off in «...»", () => {
    assert.equal(sagaCleanName(before), "Antes del amanecer");
  });

  it("also catches the single-character ellipsis", () => {
    assert.equal(sagaCleanName({ ...before, name: "Antes de…" }), "Antes del amanecer");
  });

  it("keeps a whole name, without «Colección»", () => {
    assert.equal(sagaCleanName(alien), "Alien");
    assert.equal(sagaCleanName(parseSaga(SAMPLE_BEFORE_COLLECTION, 80)!), "Antes del amanecer");
  });
});

describe("sagaSpanLine", () => {
  it("counts the films and spans their years", () => {
    assert.equal(sagaSpanLine(before), "3 películas · 1995–2013");
  });

  it("drops the span when no part has a year, and repeats nothing for one year", () => {
    const undated = { ...before, parts: before.parts.map((part) => ({ ...part, year: null })) };
    assert.equal(sagaSpanLine(undated), "3 películas");
    const sameYear = { ...before, parts: before.parts.map((part) => ({ ...part, year: 2004 })) };
    assert.equal(sagaSpanLine(sameYear), "3 películas · 2004");
  });
});

describe("sagaNextPart", () => {
  it("offers the part right after the open one when none is watched", () => {
    const next = sagaNextPart(before, sagaProgressFrom(before, []));
    assert.equal(next.kind, "next");
    assert.ok(next.kind === "next");
    assert.equal(next.part.tmdbId, 80);
    assert.equal(next.direction, "after");
  });

  it("goes back when the missing part is earlier («Antes de esta»)", () => {
    // Alien³ is part 3; parts 4 and 5 are watched, 1 and 2 are not.
    const progress = sagaProgressFrom(alien, [
      { tmdbId: 8078, watched: true, inWatchlist: false },
      { tmdbId: 945961, watched: true, inWatchlist: false },
    ]);
    const next = sagaNextPart(alien, progress);
    assert.ok(next.kind === "next");
    assert.equal(next.part.tmdbId, 679);
    assert.equal(next.direction, "before");
  });

  it("prefers the later part when two are just as near", () => {
    const next = sagaNextPart(alien, sagaProgressFrom(alien, []));
    assert.ok(next.kind === "next");
    assert.equal(next.part.part, 4);
  });

  it("says the saga is complete when every part is watched", () => {
    const rows = before.parts.map((part) => ({ tmdbId: part.tmdbId, watched: true, inWatchlist: false }));
    assert.deepEqual(sagaNextPart(before, sagaProgressFrom(before, rows)), { kind: "complete" });
  });

  it("offers nothing when only the open film is left", () => {
    const rows = before.parts
      .filter((part) => !part.current)
      .map((part) => ({ tmdbId: part.tmdbId, watched: true, inWatchlist: false }));
    assert.deepEqual(sagaNextPart(before, sagaProgressFrom(before, rows)), { kind: "only-this" });
  });
});

describe("sagaShortPlatformName", () => {
  it("drops the store channel a service rides on", () => {
    assert.equal(sagaShortPlatformName("Diamond Films Amazon Channel"), "Diamond Films");
    assert.equal(sagaShortPlatformName("MUBI Apple TV Channel"), "MUBI");
    assert.equal(sagaShortPlatformName("Paramount Plus Roku Premium Channel"), "Paramount+");
  });

  it("keeps short names and the words of rent and buy", () => {
    assert.equal(sagaShortPlatformName("HBO Max"), "HBO Max");
    assert.equal(sagaShortPlatformName("Renta en Amazon Video"), "Renta en Amazon Video");
    assert.equal(sagaShortPlatformName("Amazon Prime Video"), "Prime Video");
  });
});

describe("sagaLogoChip", () => {
  it("keeps TUYA as a word next to your platform's logo", () => {
    assert.deepEqual(sagaLogoChip({ kind: "mine", label: "HBO Max" }), {
      word: "TUYA",
      platform: "HBO Max",
      initial: "H",
    });
  });

  it("shows only the logo for another included platform, short name for readers", () => {
    assert.deepEqual(sagaLogoChip({ kind: "included", label: "Diamond Films Amazon Channel" }), {
      word: null,
      platform: "Diamond Films",
      initial: "D",
    });
  });

  it("says «Renta» or «Compra» in a word and keeps the store as the logo", () => {
    assert.deepEqual(sagaLogoChip({ kind: "rent", label: "Renta en Apple TV" }), {
      word: "Renta",
      platform: "Apple TV",
      initial: "A",
    });
    assert.deepEqual(sagaLogoChip({ kind: "rent", label: "Compra en Google Play Movies" }), {
      word: "Compra",
      platform: "Google Play Movies",
      initial: "G",
    });
  });

  it("has no logo when the part cannot be seen in Mexico", () => {
    assert.equal(sagaLogoChip({ kind: "none", label: "No está en México" }), null);
  });
});
