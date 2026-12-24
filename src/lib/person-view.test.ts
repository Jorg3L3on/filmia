import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { releaseDateLabel } from "./person-view";

const today = "2026-12-23";

describe("releaseDateLabel", () => {
  it("labels dates in Spanish, with the year only when it is not this one", () => {
    assert.equal(releaseDateLabel("2026-11-25", today), "25 nov");
    assert.equal(releaseDateLabel("2027-03-25", today), "25 mar 2027");
  });
});
