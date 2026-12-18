import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getBuscarHistory } from "@/lib/buscar-history";
import { EMPTY_BUSCAR_HISTORY, HISTORY_ROW_SIZE, hasBuscarHistory } from "@/lib/buscar-history/types";

describe("buscar history (FIL-IDEA44)", () => {
  it("keeps 15 per row", () => {
    assert.equal(HISTORY_ROW_SIZE, 15);
  });

  it("has no history when the three rows are empty", () => {
    assert.equal(hasBuscarHistory(EMPTY_BUSCAR_HISTORY), false);
  });

  it("has history when any one row has an item", () => {
    const watch = { titleId: "t1", kind: "MOVIE" as const, name: "Dune", posterPath: null, watchedAt: "2026-12-01T12:00:00.000Z", rating: 8 };
    assert.equal(hasBuscarHistory({ ...EMPTY_BUSCAR_HISTORY, watched: [watch] }), true);
  });

  it("loads three empty rows in the skeleton", async () => {
    assert.deepEqual(await getBuscarHistory("user-fil-idea44"), EMPTY_BUSCAR_HISTORY);
  });
});
