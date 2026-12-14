import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TitleKind } from "@/db/enums";
import { SAMPLE_ALIEN_COLLECTION, SAMPLE_BEFORE_COLLECTION } from "./fixtures";
import { readSaga } from "./store";

describe("readSaga", () => {
  it("reads the collection of a movie in release order", async () => {
    const saga = await readSaga(76, TitleKind.MOVIE, async () => SAMPLE_BEFORE_COLLECTION);
    assert.ok(saga);
    assert.deepEqual(
      saga.parts.map((part) => part.year),
      [1995, 2004, 2013],
    );
    assert.equal(saga.currentPart, 1);
  });

  it("answers null without asking TMDB for a series or a missing id", async () => {
    let calls = 0;
    const reader = async () => {
      calls += 1;
      return SAMPLE_ALIEN_COLLECTION;
    };
    assert.equal(await readSaga(348, TitleKind.SERIES, reader), null);
    assert.equal(await readSaga(null, TitleKind.MOVIE, reader), null);
    assert.equal(calls, 0);
  });

  it("answers null when the film is in no collection", async () => {
    assert.equal(await readSaga(550, TitleKind.MOVIE, async () => null), null);
  });

  it("answers null instead of throwing when TMDB fails", async () => {
    const saga = await readSaga(348, TitleKind.MOVIE, async () => {
      throw new Error("TMDB 503");
    });
    assert.equal(saga, null);
  });
});
