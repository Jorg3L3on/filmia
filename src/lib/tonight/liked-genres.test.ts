import assert from "node:assert/strict";
import { test } from "node:test";
import { likedGenres } from "./group";

test("FIL-141 · genres read as a sentence: with article, and the verb agrees", () => {
  assert.equal(likedGenres(["drama"]), "gusta el drama");
  assert.equal(likedGenres(["aventura", "drama"]), "gustan la aventura y el drama");
  assert.equal(likedGenres(["rarísimo"]), "gusta el género rarísimo");
});
