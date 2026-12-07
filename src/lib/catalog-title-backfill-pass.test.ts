import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  INITIAL_TITLE_BACKFILL_STATE,
  parseTitleBackfillState,
  runTitleBackfillPass,
  type CatalogTitleRow,
  type TitleBackfillState,
} from "@/lib/catalog-title-backfill";
import { TmdbRequestError } from "@/lib/tmdb";

const row = (n: number): CatalogTitleRow => ({
  id: `c${String(n).padStart(3, "0")}`,
  tmdbId: n,
  kind: "MOVIE",
  name: `Título ${n}`,
  originalName: null,
  alternateNames: [],
});

/** A fake catalog sorted by id, a fake clock and a record of every TMDB call and write. */
const harness = (total: number, options: { msPerCall?: number; rateLimitOn?: Set<number> } = {}) => {
  const catalog = Array.from({ length: total }, (_, index) => row(index + 1));
  const saved: TitleBackfillState[] = [];
  const calls: number[] = [];
  const writes: string[] = [];
  let clock = 0;
  return {
    saved,
    calls,
    writes,
    deps: {
      loadAfter: async (cursor: string | null, limit: number) =>
        catalog.filter((film) => cursor == null || film.id > cursor).slice(0, limit),
      countAfter: async (cursor: string | null) =>
        catalog.filter((film) => cursor == null || film.id > cursor).length,
      saveState: async (state: TitleBackfillState) => {
        saved.push(state);
      },
      resolve: async (film: CatalogTitleRow) => {
        calls.push(film.tmdbId);
        clock += options.msPerCall ?? 0;
        if (options.rateLimitOn?.has(film.tmdbId)) {
          throw new TmdbRequestError("rate_limit", "429", 1);
        }
        // Even rows get a Mexican title; odd rows are already right.
        return film.tmdbId % 2 === 0 ? { name: `${film.name} MX`, originalName: film.name } : {};
      },
      write: async (film: CatalogTitleRow) => {
        writes.push(film.id);
      },
      sleep: async () => {},
      now: () => clock,
      pauseMs: 0,
      batchSize: 4,
    },
  };
};

describe("daily production title backfill (FIL-70)", () => {
  it("walks rows after the cursor in id order, writes only changed rows, saves the cursor", async () => {
    const h = harness(10);
    const result = await runTitleBackfillPass({
      ...h.deps,
      state: { ...INITIAL_TITLE_BACKFILL_STATE, cursor: "c004" },
      budgetMs: 60_000,
    });

    assert.deepEqual(h.calls, [5, 6, 7, 8, 9, 10]);
    assert.deepEqual(h.writes, ["c006", "c008", "c010"]);
    assert.equal(result.status, "done");
    assert.deepEqual([result.updated, result.unchanged, result.failed, result.left], [3, 3, 0, 0]);
    // Saved after each finished batch (c008, then c010) and once at the end.
    assert.deepEqual(
      h.saved.map((state) => state.cursor),
      ["c008", "c010", "c010"],
    );
  });

  it("starts no batch after the budget and the next run continues from there", async () => {
    const h = harness(20, { msPerCall: 1000 });
    const first = await runTitleBackfillPass({ ...h.deps, state: INITIAL_TITLE_BACKFILL_STATE, budgetMs: 7_000 });

    // Two batches of 4 (8 s) — the third would start past the 7 s budget.
    assert.equal(first.status, "paused");
    assert.equal(first.state.cursor, "c008");
    assert.equal(first.left, 12);
    assert.equal(first.state.done, false);

    const second = await runTitleBackfillPass({ ...h.deps, state: first.state, budgetMs: 60_000 });
    assert.equal(second.status, "done");
    assert.deepEqual(h.calls, Array.from({ length: 20 }, (_, index) => index + 1));
    assert.equal(second.state.updated, 10);
    assert.equal(second.state.unchanged, 10);
    assert.equal(second.state.startedAt, first.state.startedAt);
  });

  it("marks done after the last row and later runs make no TMDB calls", async () => {
    const h = harness(3);
    const first = await runTitleBackfillPass({ ...h.deps, state: INITIAL_TITLE_BACKFILL_STATE, budgetMs: 60_000 });
    assert.equal(first.state.done, true);
    assert.ok(first.state.finishedAt);

    const callsBefore = h.calls.length;
    const savesBefore = h.saved.length;
    const later = await runTitleBackfillPass({ ...h.deps, state: first.state, budgetMs: 60_000 });
    assert.equal(later.status, "done_already");
    assert.equal(h.calls.length, callsBefore);
    assert.equal(h.saved.length, savesBefore);
  });

  it("an exhausted 429 ends the run with the cursor at the last finished batch", async () => {
    // Row 6 is in the second batch (5–8): batch one finishes, batch two stops on the 429.
    const h = harness(12, { rateLimitOn: new Set([6]) });
    const result = await runTitleBackfillPass({ ...h.deps, state: INITIAL_TITLE_BACKFILL_STATE, budgetMs: 60_000 });

    assert.equal(result.status, "rate_limited");
    assert.equal(result.state.cursor, "c004");
    assert.equal(result.state.done, false);
    assert.equal(result.left, 8);
    assert.equal(h.saved.at(-1)?.cursor, "c004");
    // No row after the 429 was asked for.
    assert.equal(Math.max(...h.calls), 6);
  });

  it("an unreadable stored state starts over and is never read as done", () => {
    assert.deepEqual(parseTitleBackfillState(null), INITIAL_TITLE_BACKFILL_STATE);
    assert.deepEqual(parseTitleBackfillState("x"), INITIAL_TITLE_BACKFILL_STATE);
    assert.equal(parseTitleBackfillState({ done: "yes", cursor: 4 }).done, false);
    assert.equal(parseTitleBackfillState({ done: "yes", cursor: 4 }).cursor, null);
    assert.equal(parseTitleBackfillState({ cursor: "c010", done: true, updated: 3 }).updated, 3);
  });

  it("is scheduled in vercel.json after cine", () => {
    const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as {
      schedules: Record<string, { schedule: string; path: string; requestMethod: string }>;
    };
    assert.deepEqual(vercel.schedules["catalog-titles"], {
      schedule: "30 10 * * *",
      path: "/api/cron/catalog-titles",
      requestMethod: "GET",
    });
  });
});
