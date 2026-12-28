import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cuando } from "@/lib/pide/antojos";
import { DEFAULT_PREFS, onlyKindOf, toggleOnly } from "@/lib/pide/prefs";

describe("Se me antoja", () => {
  it("says when a past ask was, the way a person would", () => {
    assert.equal(cuando("2026-12-28", "2026-12-28"), "Hoy");
    assert.equal(cuando("2026-12-27", "2026-12-28"), "Ayer");
    assert.equal(cuando("2026-12-24", "2026-12-28"), "Jueves");
    assert.equal(cuando("2026-12-12", "2026-12-28"), "12 dic");
    assert.equal(cuando("2025-11-30", "2026-12-28"), "30 nov 2025");
  });

  it("«Películas» and «Series» leave one kind; a second tap brings both back", () => {
    const movies = toggleOnly(DEFAULT_PREFS, "movies");
    assert.deepEqual([onlyKindOf(DEFAULT_PREFS), onlyKindOf(movies)], [null, "movies"]);
    assert.equal(onlyKindOf(toggleOnly(movies, "series")), "series");
    assert.deepEqual(toggleOnly(movies, "movies"), DEFAULT_PREFS);
  });
});
