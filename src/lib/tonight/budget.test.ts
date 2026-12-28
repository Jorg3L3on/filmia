import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  fitsRuntime,
  foldGenre,
  matchesGenres,
} from "./budget";

describe("time budgets", () => {
  it("fitsRuntime: the limit is inclusive and unknown never fits a limit", () => {
    assert.equal(fitsRuntime(90, 90), true);
    assert.equal(fitsRuntime(91, 90), false);
    assert.equal(fitsRuntime(null, 90), false);
    assert.equal(fitsRuntime(null, null), true);
  });
});

describe("genres (FIL-I31-2)", () => {
  it("matchesGenres folds accents and case, needs whole names, and no list matches all", () => {
    assert.equal(matchesGenres([{ name: "Animación" }], ["animacion"]), true);
    assert.equal(matchesGenres([{ name: "Ciencia ficción" }], ["Ciencia"]), false);
    assert.equal(matchesGenres([], ["Drama"]), false);
    assert.equal(matchesGenres(null, undefined), true);
    assert.equal(foldGenre(" Bélica "), "belica");
  });
});
