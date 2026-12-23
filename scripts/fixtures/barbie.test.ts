import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BARBIE_CATALOG, BARBIE_TITLE_ID } from "./barbie";

describe("Barbie fixed ficha (FIL-96)", () => {
  it("has a fixed id, a poster and a valid ambient colour", () => {
    assert.match(BARBIE_TITLE_ID, /^cmaudit0/);
    assert.match(BARBIE_CATALOG.posterPath, /^\/.+\.jpg$/);
    assert.match(BARBIE_CATALOG.posterAmbient, /^\d{1,3} \d{1,3} \d{1,3}$/);
    assert.ok(BARBIE_CATALOG.posterAmbient.split(" ").every((n) => Number(n) <= 255));
    assert.ok(BARBIE_CATALOG.overview.length > 20);
  });
});
