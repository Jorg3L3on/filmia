import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { WatchlistCartelera } from "@/components/watchlist/WatchlistCartelera";
import { parseNightEnds } from "@/lib/tonight/time";
import type { WatchlistFicha } from "@/lib/watchlist-ficha";
import { ROWS_FIRST } from "@/lib/watchlist-rows-drawn";

const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;

const ficha = (n: number): WatchlistFicha => ({
  id: `t${n}`,
  rank: n,
  name: `Película ${n}`,
  originalName: null,
  kind: "MOVIE",
  year: 2020,
  runtimeMinutes: 100,
  meta: "2020 · Película",
  genres: ["Drama"],
  genreIds: [18],
  imdbRating: null,
  platform: null,
  availableOnMine: false,
  awardLabel: null,
  reasons: [],
  overview: null,
  credits: null,
  creditParts: null,
  queueNote: null,
  addedAt: "2026-01-01T00:00:00.000Z",
  availableSince: null,
  snoozedUntil: null,
  posterPath: null,
  backdropPath: null,
  posterAmbient: null,
  rating: null,
  review: null,
  seriesStatus: null,
  seriesSeason: null,
});

const render = (total: number, displayIds?: string[]) =>
  renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router },
      createElement(WatchlistCartelera, {
        fichas: Array.from({ length: total }, (_, index) => ficha(index + 1)),
        displayIds,
        listId: "l1",
        queue: { value: Array.from({ length: total }, (_, index) => `t${index + 1}`), isPending: false, run() {} },
        nightEnds: parseNightEnds(null),
      }),
    ),
  );
const rowIds = (html: string) => [...html.matchAll(/<li[^>]* data-ficha="([^"]+)"/g)].map((match) => match[1]);
const drawn = (html: string) => html.match(/class="ficha-row/g)?.length ?? 0;
const tags = (html: string) => html.match(/<[a-z]/g)?.length ?? 0;

describe("Quiero ver: the whole list, only the first rows drawn (FIL-119)", () => {
  it("keeps every title in the list, once and in order, but draws only the first ones", () => {
    const html = render(500);
    // #1 is the compact hero; the list goes from #2 to the end.
    assert.deepEqual(rowIds(html), Array.from({ length: 499 }, (_, index) => `t${index + 2}`));
    assert.equal(drawn(html), ROWS_FIRST);
    assert.match(html, /<li data-ficha="t500" class="ficha-waiting">Película 500<\/li>/);
  });

  it("adds one element per waiting title, not a whole row", () => {
    assert.equal(tags(render(500)) - tags(render(100)), 400);
  });

  it("draws a short list whole and follows the header's result", () => {
    const short = render(20);
    assert.equal(drawn(short), 19);
    assert.doesNotMatch(short, /ficha-waiting/);
    assert.deepEqual(rowIds(render(500, ["t3", "t90", "t400"])), ["t90", "t400"]);
  });
});
