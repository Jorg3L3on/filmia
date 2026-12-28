import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isoDateToUtcNoon } from "@/lib/dates";
import { isFutureDiaryDate, latestDayAnywhere } from "@/lib/diary-date";
import { parseDiaryLog } from "@/lib/title-preview";

// 8 p. m. on the 28th in Mexico is already the 29th in UTC.
const NIGHT_IN_MEXICO = new Date("2026-12-29T02:00:00Z");
const day = (iso: string) => isoDateToUtcNoon(iso);

describe("a diary date that has not arrived (FIL-145)", () => {
  it("accepts today and before, also late at night", () => {
    assert.equal(isFutureDiaryDate(day("2026-12-28"), NIGHT_IN_MEXICO), false);
    assert.equal(isFutureDiaryDate(day("2019-03-01"), NIGHT_IN_MEXICO), false);
    assert.equal(isFutureDiaryDate(null, NIGHT_IN_MEXICO), false);
  });

  it("accepts the day it already is somewhere, never a later one", () => {
    assert.equal(latestDayAnywhere(NIGHT_IN_MEXICO), "2026-12-29");
    assert.equal(isFutureDiaryDate(day("2026-12-29"), NIGHT_IN_MEXICO), false);
    assert.equal(isFutureDiaryDate(day("2026-12-30"), NIGHT_IN_MEXICO), true);
    assert.equal(isFutureDiaryDate(day("2028-01-15"), NIGHT_IN_MEXICO), true);
  });

  it("a link to a future day of the diary opens on today", () => {
    assert.deepEqual(parseDiaryLog({ fecha: "2999-01-15" }), { date: null });
    assert.deepEqual(parseDiaryLog({ fecha: "2024-01-15" }), { date: "2024-01-15" });
  });
});
