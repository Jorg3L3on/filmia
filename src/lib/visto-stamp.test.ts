import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stampTop, vistoStampLabel } from "./visto-stamp";

describe("vistoStampLabel (FIL-I46-5)", () => {
  it("reads like a rubber stamp", () => {
    assert.equal(vistoStampLabel(new Date(2026, 10, 9, 23, 30)), "VISTA · 9 nov");
    assert.equal(vistoStampLabel(new Date(2026, 0, 31)), "VISTA · 31 ene");
  });

  it("lands by the toast that names the film, never over the list", () => {
    assert.equal(stampTop({ top: 480, bottom: 580 }, 36), 430);
    assert.equal(stampTop({ top: 12, bottom: 90 }, 36), 104);
  });
});
