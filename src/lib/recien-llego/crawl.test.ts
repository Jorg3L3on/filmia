import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { crawlDay, runPlatformCrawl } from "./crawl";
import { ARRIVAL_ORIGIN_VALUES, CRAWL_STATUS_VALUES, isArrivalOrigin, isCrawlStatus } from "./origins";

describe("FIL-IDEA42 · platform crawl skeleton", () => {
  it("is scheduled in vercel.json before watch-providers", () => {
    const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as {
      schedules: Record<string, { schedule: string; path: string; requestMethod: string }>;
    };
    assert.deepEqual(vercel.schedules["platform-crawl"], {
      schedule: "30 8 * * *",
      path: "/api/cron/platform-crawl",
      requestMethod: "GET",
    });
  });

  it("answers without doing anything yet", async () => {
    const result = await runPlatformCrawl({ now: new Date("2026-12-18T09:00:00Z"), budgetMs: 1000 });
    assert.deepEqual(result, { day: "2026-12-18", ran: false, pagesFetched: 0, arrivals: 0, catalogAdded: 0 });
  });

  it("names the crawl day in Mexico City time", () => {
    assert.equal(crawlDay(new Date("2026-12-18T05:59:00Z")), "2026-12-17");
    assert.equal(crawlDay(new Date("2026-12-18T06:00:00Z")), "2026-12-18");
  });

  it("knows the three origins and five crawl states", () => {
    assert.deepEqual([...ARRIVAL_ORIGIN_VALUES], ["revision", "estreno", "recorrido"]);
    assert.deepEqual([...CRAWL_STATUS_VALUES], ["running", "complete", "partial", "baseline", "failed"]);
    assert.ok(isArrivalOrigin("estreno") && !isArrivalOrigin("otro") && !isArrivalOrigin(null));
    assert.ok(isCrawlStatus("partial") && !isCrawlStatus("done"));
  });
});
