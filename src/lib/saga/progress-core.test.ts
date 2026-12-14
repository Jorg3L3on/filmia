import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSaga } from "./index";
import { SAMPLE_HANNIBAL_COLLECTION } from "./fixtures";
import { EMPTY_SAGA_PROGRESS, sagaBarSegments, sagaProgressFrom, sagaProgressLine } from "./progress-core";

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
