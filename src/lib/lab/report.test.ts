import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { countRank, emptyCounts } from "@/lib/lab/holdout";
import { LAB_REPORT_VERSION, RankingTally, isCountsOnly, parseLabReport, type LabReport } from "@/lib/lab/report";

const known = new Map([
  ["imdb", "Orden de IMDb"],
  ["popularidad", "Lo más visto"],
]);

const report = (): LabReport => {
  const tally = new RankingTally("imdb", "Orden de IMDb");
  const counts = emptyCounts();
  for (const rank of [1, 4, 30, 400]) countRank(counts, rank);
  tally.add(counts);
  tally.add(emptyCounts()); // an account with nothing hidden does not count
  return {
    version: LAB_REPORT_VERSION,
    ranAt: "2026-11-30T15:00:00.000Z",
    ms: 1200,
    accounts: 1,
    skipped: 0,
    poolSize: 4800,
    minSaved: 20,
    rankings: [tally.row()],
  };
};

describe("lab report is counts only (FIL-I65-1)", () => {
  it("summarises a ranking with counts and a median", () => {
    const [row] = report().rankings;
    assert.deepEqual(row, { id: "imdb", label: "Orden de IMDb", accounts: 1, hidden: 4, top3: 1, top10: 2, firstScreen: 2, top50: 3, medianRank: 17 });
    assert.ok(isCountsOnly(report(), known));
  });

  it("refuses a report that carries a title, an email, an id or an unknown ranking", () => {
    const leaks: Array<(value: LabReport) => unknown> = [
      (value) => ({ ...value, title: "El Padrino" }),
      (value) => ({ ...value, accounts: "normal@auditoria.test" }),
      (value) => ({ ...value, rankings: [{ ...value.rankings[0]!, label: "normal@auditoria.test" }] }),
      (value) => ({ ...value, rankings: [{ ...value.rankings[0]!, id: "a3f1c0d2e4b5a6978877665544332211" }] }),
      (value) => ({ ...value, rankings: [{ ...value.rankings[0]!, hiddenIds: ["a3f1"] }] }),
      (value) => ({ ...value, rankings: [{ ...value.rankings[0]!, top3: -1 }] }),
      (value) => ({ ...value, ranAt: "El Padrino" }),
    ];
    for (const leak of leaks) {
      assert.equal(isCountsOnly(leak(report()), known), false);
      assert.equal(parseLabReport(leak(report()), known), null);
    }
  });
});
