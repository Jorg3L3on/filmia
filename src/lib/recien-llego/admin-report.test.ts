import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { crawlReport, summarizeArrivals } from "./admin-report";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-18T18:00:00Z");
const offer = (providerId: number, name: string) => ({ providerId, name, logoPath: null, logoUrl: null });
const providers = (...flatrate: ReturnType<typeof offer>[]) => ({ link: null, flatrate, rent: [], buy: [] });

describe("FIL-I84-5 · arrivals of the last 14 days", () => {
  it("counts by platform and by origin, week and fortnight", () => {
    const summary = summarizeArrivals(
      [
        { availableSince: new Date(now.getTime() - 1 * DAY), arrivalOrigin: "estreno", watchProvidersMx: providers(offer(8, "Netflix")) },
        { availableSince: new Date(now.getTime() - 3 * DAY), arrivalOrigin: "recorrido", watchProvidersMx: providers(offer(8, "Netflix"), offer(337, "Disney Plus")) },
        { availableSince: new Date(now.getTime() - 10 * DAY), arrivalOrigin: "revision", watchProvidersMx: providers(offer(119, "Amazon Prime Video")) },
        { availableSince: new Date(now.getTime() - 12 * DAY), arrivalOrigin: null, watchProvidersMx: null },
        { availableSince: new Date(now.getTime() - 20 * DAY), arrivalOrigin: "revision", watchProvidersMx: providers(offer(8, "Netflix")) },
      ],
      now,
    );
    assert.equal(summary.total, 4);
    assert.equal(summary.week, 2);
    assert.deepEqual(summary.byPlatform, [
      { platform: "NETFLIX", label: "Netflix", count: 2 },
      { platform: "DISNEY", label: "Disney+", count: 1 },
      { platform: "PRIME", label: "Prime Video", count: 1 },
    ]);
    assert.equal(summary.withoutPlatform, 1);
    assert.deepEqual(summary.byOrigin, [
      { origin: "revision", label: "Revisión", count: 1 },
      { origin: "estreno", label: "Estreno", count: 1 },
      { origin: "recorrido", label: "Recorrido", count: 1 },
      { origin: null, label: "Sin origen", count: 1 },
    ]);
  });

  it("drops the «sin origen» row when every arrival has one", () => {
    const summary = summarizeArrivals([], now);
    assert.equal(summary.total, 0);
    assert.deepEqual(summary.byPlatform, []);
    assert.deepEqual(summary.byOrigin.map((row) => row.origin), ["revision", "estreno", "recorrido"]);
  });
});

describe("FIL-I84-5 · today's crawl", () => {
  const run = (status: string) => ({ status, pagesFetched: 12, titlesSeen: 900, arrivals: 7, catalogAdded: 3, error: null });

  it("names each way it can end, with what it added", () => {
    assert.deepEqual(crawlReport(run("complete")), { state: "complete", label: "Completo", tone: "ok", arrivals: 7, catalogAdded: 3, titlesSeen: 900, error: null });
    assert.equal(crawlReport(run("partial")).label, "Parcial");
    assert.equal(crawlReport(run("partial")).tone, "warn");
    assert.equal(crawlReport(run("baseline")).label, "Base del primer día");
    assert.equal(crawlReport(run("running")).label, "En curso");
    assert.equal(crawlReport({ ...run("failed"), error: "TMDB 500" }).error, "TMDB 500");
    assert.equal(crawlReport(run("failed")).tone, "danger");
  });

  it("says it did not run when there is no row for today", () => {
    assert.deepEqual(crawlReport(null), { state: "none", label: "No corrió", tone: "danger", arrivals: 0, catalogAdded: 0, titlesSeen: 0, error: null });
  });
});
