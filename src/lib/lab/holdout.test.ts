import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { imdbOrder, popularityOrder, qualityOf } from "@/lib/lab/baselines";
import { buildFolds, foldOf, hash32, holdout, medianOf, rankOf } from "@/lib/lab/holdout";
import type { LabEvidence, LabTitle, Ranker } from "@/lib/lab/types";

/** A synthetic catalog: `pool` unowned titles and `saved` + `watched` library titles. */
const fixture = (pool: number, saved: number, watched = 10) => {
  const title = (id: string, index: number): LabTitle => ({ id, imdbRating: 5 + (index % 40) / 10, imdbVotes: 500 + index * 37, year: 1950 + (index % 75), runtimeMinutes: 80 + (index % 60) });
  const unowned = Array.from({ length: pool }, (_, index) => title(`pool-${index}`, index));
  const library: LabEvidence[] = [
    ...Array.from({ length: saved }, (_, index) => ({ id: `saved-${index}`, saved: true, rating: null, implied: false })),
    ...Array.from({ length: watched }, (_, index) => ({ id: `seen-${index}`, saved: false, rating: 8, implied: false })),
  ];
  const libraryTitles = new Map(library.map((entry, index) => [entry.id, title(entry.id, index + pool)]));
  return { pool: unowned, library, libraryTitles };
};

/** Knows the answer: every hidden title scores above the pool. */
const perfect: Ranker = {
  id: "perfect",
  label: "Perfect",
  score: ({ pool, hidden }) => Float64Array.from(pool, (title) => (hidden.has(title.id) ? 1 : 0)),
};

/** A fixed pseudo-random order that never looks at the evidence. */
const random: Ranker = {
  id: "random",
  label: "Random",
  score: ({ pool }) => Float64Array.from(pool, (title) => hash32(`random:${title.id}`)),
};

describe("lab hold-out (FIL-I65-1)", () => {
  it("assigns folds deterministically by catalog id", () => {
    const ids = Array.from({ length: 200 }, (_, index) => `catalog-${index}`);
    const first = ids.map((id) => foldOf(id));
    assert.deepEqual(ids.map((id) => foldOf(id)), first);
    // Every fold gets some ids and none gets most of them.
    for (let fold = 0; fold < 5; fold += 1) {
      const size = first.filter((value) => value === fold).length;
      assert.ok(size > 20 && size < 70, `fold ${fold} has ${size}`);
    }
    // Building the folds twice hides the same titles, and every saved title exactly once.
    const data = fixture(100, 30);
    const once = buildFolds(data).map((fold) => [...fold.hidden].sort());
    assert.deepEqual(buildFolds(data).map((fold) => [...fold.hidden].sort()), once);
    assert.equal(once.flat().length, 30);
    assert.equal(new Set(once.flat()).size, 30);
  });

  it("never hands a ranking the hidden titles as evidence", async () => {
    const data = fixture(50, 25);
    let checked = 0;
    await holdout(data, {
      id: "spy",
      label: "Spy",
      score: ({ evidence, hidden, pool }) => {
        for (const entry of evidence) assert.ok(!hidden.has(entry.id));
        for (const id of hidden) assert.ok(pool.some((title) => title.id === id));
        checked += 1;
        return new Float64Array(pool.length);
      },
    });
    assert.ok(checked >= 3);
  });

  it("scores a perfect ranking with every hidden title in the top 3", async () => {
    // Two saved titles per fold: a perfect ranking fills ranks 1 and 2 of each fold.
    const perFold = new Map<number, string[]>();
    for (let index = 0; [...perFold.values()].flat().length < 10; index += 1) {
      const id = `saved-${index}`;
      const bucket = perFold.get(foldOf(id)) ?? [];
      if (bucket.length < 2) perFold.set(foldOf(id), [...bucket, id]);
    }
    const ids = [...perFold.values()].flat();
    const base = fixture(800, 0);
    const library = [...base.library, ...ids.map((id) => ({ id, saved: true, rating: null, implied: false }))];
    const libraryTitles = new Map([...base.libraryTitles, ...ids.map((id): [string, LabTitle] => [id, { id, imdbRating: 6, imdbVotes: 10, year: 2000, runtimeMinutes: 90 }])]);
    const counts = await holdout({ pool: base.pool, library, libraryTitles }, perfect);
    assert.equal(counts.hidden, 10);
    assert.equal(counts.top3, 10);
  });

  it("scores a random ranking near chance", async () => {
    const data = fixture(2000, 200);
    const counts = await holdout(data, random);
    // Chance for the top 24 of about 2,040 is ~1.2 %: about 2.4 of 200.
    assert.equal(counts.hidden, 200);
    assert.ok(counts.top24 <= 10, `random put ${counts.top24} on the first screen`);
    const median = medianOf(counts.ranks)!;
    assert.ok(median > 700 && median < 1350, `random median rank ${median}`);
  });

  it("breaks ties against the hidden title", () => {
    const pool: LabTitle[] = ["a", "b", "c"].map((id) => ({ id, imdbRating: null, imdbVotes: null, year: null, runtimeMinutes: null }));
    const flat = new Float64Array(3);
    const ranks = [0, 1, 2].map((index) => rankOf(flat, pool, index)).sort();
    assert.deepEqual(ranks, [1, 2, 3]);
    // -Infinity (a title the ranking cannot show) lands after everything.
    assert.equal(rankOf(Float64Array.from([1, Number.NEGATIVE_INFINITY, 0]), pool, 1), 3);
  });

  it("orders the baselines by trusted IMDb rating and by votes", async () => {
    const pool: LabTitle[] = [
      { id: "few-votes", imdbRating: 9.5, imdbVotes: 40, year: 2020, runtimeMinutes: 90 },
      { id: "classic", imdbRating: 8.5, imdbVotes: 900_000, year: 1972, runtimeMinutes: 175 },
      { id: "fine", imdbRating: 7, imdbVotes: 5_000, year: 2010, runtimeMinutes: 100 },
    ];
    assert.equal(qualityOf(pool[0]!), 5);
    const input = { evidence: [], hidden: new Set<string>(), pool };
    assert.deepEqual([...(await imdbOrder.score(input))], [5, 8.5, 7]);
    const popular = await popularityOrder.score(input);
    assert.ok(popular[1]! > popular[2]! && popular[2]! > popular[0]!);
  });
});
