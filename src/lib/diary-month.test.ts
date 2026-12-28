import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clampDiaryMonth, currentDiaryMonth, diaryEmptyCopy, nextDiaryMonth } from "./diary-month";

/** 31 December, 8 pm in Mexico: already January in UTC. */
const LAST_NIGHT = new Date("2027-01-01T02:00:00Z");

describe("the diary's months (FIL-148)", () => {
  it("takes the month from Mexico's calendar", () => {
    assert.equal(currentDiaryMonth(LAST_NIGHT), "2026-12");
    assert.equal(currentDiaryMonth(new Date("2027-01-01T07:00:00Z")), "2027-01");
  });

  it("goes forward only up to the current month", () => {
    assert.equal(nextDiaryMonth("2026-11", LAST_NIGHT), "2026-12");
    assert.equal(nextDiaryMonth("2026-12", LAST_NIGHT), null);
    assert.equal(nextDiaryMonth("2025-12", LAST_NIGHT), "2026-01");
  });

  it("opens the current month for one still to come, and leaves the past alone", () => {
    assert.equal(clampDiaryMonth("2027-03", LAST_NIGHT), "2026-12");
    assert.equal(clampDiaryMonth("2026-12", LAST_NIGHT), "2026-12");
    assert.equal(clampDiaryMonth("2019-04", LAST_NIGHT), "2019-04");
  });
});

describe("an empty month says why (01-3)", () => {
  const month = { monthName: "noviembre" };
  it("names the month when the diary has other ones", () => {
    const copy = diaryEmptyCopy({ ...month, hasActiveFilters: false, hasAnyTitles: true });
    assert.equal(copy.title, "Nada visto en noviembre");
    assert.equal(copy.action, "buscar");
  });
  it("blames the filters first, and the whole diary only when it has nothing", () => {
    assert.equal(diaryEmptyCopy({ ...month, hasActiveFilters: true, hasAnyTitles: true }).action, "filtros");
    assert.equal(diaryEmptyCopy({ ...month, hasActiveFilters: false, hasAnyTitles: false }).title, "Tu diario está vacío");
  });
});
