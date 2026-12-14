import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSaga } from "./index";
import { SAMPLE_HANNIBAL_COLLECTION } from "./fixtures";
import {
  EMPTY_SAGA_PROGRESS,
  sagaBarSegments,
  sagaDecadeJumps,
  sagaProgressFrom,
  sagaProgressLine,
  sagaTimelineKnots,
} from "./progress-core";
import type { Saga, SagaPart } from "./index";

const hannibal = parseSaga(SAMPLE_HANNIBAL_COLLECTION, 9740)!;

describe("sagaProgressFrom", () => {
  it("counts watched parts and marks Quiero ver, ignoring films outside the saga", () => {
    const progress = sagaProgressFrom(hannibal, [
      { tmdbId: 274, watched: true, inWatchlist: false },
      { tmdbId: 9533, watched: false, inWatchlist: true },
      { tmdbId: 550, watched: true, inWatchlist: false },
    ]);
    assert.equal(progress.watchedCount, 1);
    assert.deepEqual(progress.byTmdbId[274], { watched: true, inWatchlist: false });
    assert.deepEqual(progress.byTmdbId[9533], { watched: false, inWatchlist: true });
    assert.equal(progress.byTmdbId[550], undefined);
  });

  it("merges a watched row and a Quiero ver row for the same film", () => {
    const progress = sagaProgressFrom(hannibal, [
      { tmdbId: 274, watched: false, inWatchlist: true },
      { tmdbId: 274, watched: true, inWatchlist: false },
    ]);
    assert.deepEqual(progress.byTmdbId[274], { watched: true, inWatchlist: true });
    assert.equal(progress.watchedCount, 1);
  });
});

describe("sagaProgressLine", () => {
  it("says where you are in release order and how many you saw", () => {
    const progress = sagaProgressFrom(hannibal, [{ tmdbId: 274, watched: true, inWatchlist: false }]);
    assert.equal(sagaProgressLine(hannibal, progress), "Estás en la parte 2 de 4 · Viste 1");
    assert.equal(sagaProgressLine(hannibal, EMPTY_SAGA_PROGRESS), "Estás en la parte 2 de 4 · Viste 0");
  });
});

describe("sagaBarSegments", () => {
  it("draws one segment per part: current wins over watched", () => {
    const progress = sagaProgressFrom(hannibal, [
      { tmdbId: 274, watched: true, inWatchlist: false },
      { tmdbId: 9740, watched: true, inWatchlist: false },
    ]);
    assert.deepEqual(
      sagaBarSegments(hannibal, progress).map((segment) => segment.state),
      ["watched", "current", "pending", "pending"],
    );
  });
});

describe("sagaTimelineKnots", () => {
  it("marks each knot and greens the stretch between two watched parts", () => {
    const progress = sagaProgressFrom(hannibal, [
      { tmdbId: 274, watched: true, inWatchlist: false },
      { tmdbId: 9740, watched: true, inWatchlist: false },
    ]);
    const knots = sagaTimelineKnots(hannibal, progress);
    assert.deepEqual(
      knots.map((knot) => [knot.state, knot.watched, knot.watchedToNext]),
      [
        ["watched", true, true],
        ["current", true, false],
        ["pending", false, false],
        ["pending", false, false],
      ],
    );
  });

  it("leaves every stretch plain when nothing was watched", () => {
    const knots = sagaTimelineKnots(hannibal, EMPTY_SAGA_PROGRESS);
    assert.deepEqual(knots.map((knot) => knot.watchedToNext), [false, false, false, false]);
  });
});

const longSaga = (years: (number | null)[], currentPart = 1): Saga => ({
  ...hannibal,
  currentPart,
  parts: years.map(
    (year, index): SagaPart => ({
      tmdbId: 1000 + index,
      name: `Parte ${index + 1}`,
      originalName: null,
      releaseDate: year ? `${year}-01-01` : null,
      year,
      posterPath: null,
      part: index + 1,
      current: index + 1 === currentPart,
    }),
  ),
});

describe("sagaDecadeJumps", () => {
  it("has no jumps for eight parts or fewer", () => {
    assert.deepEqual(sagaDecadeJumps(hannibal), []);
    assert.deepEqual(sagaDecadeJumps(longSaga([1962, 1963, 1964, 1965, 1967, 1969, 1971, 1971])), []);
  });

  it("points each decade at its first part past eight parts", () => {
    const saga = longSaga([1962, 1963, 1964, 1965, 1967, 1971, 1973, 1985, 2006, null]);
    assert.deepEqual(sagaDecadeJumps(saga), [
      { decade: 1960, label: "60s", index: 0 },
      { decade: 1970, label: "70s", index: 5 },
      { decade: 1980, label: "80s", index: 7 },
      { decade: 2000, label: "2000s", index: 8 },
    ]);
  });

  it("finds the decade of your part", () => {
    const saga = longSaga([1962, 1963, 1964, 1965, 1967, 1971, 1973, 1985, 2006, 2012], 9);
    const jumps = sagaDecadeJumps(saga);
    assert.equal(jumps.find((jump) => jump.index <= 8 && jump.decade === 2000)?.index, 8);
  });
});
