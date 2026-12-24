import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatLongDay, pickCartelera, premiereWeeks, weeksInTheaters } from "./cine-core";

const film = (tmdbId: number, popularity: number, mxReleaseDate = "2026-12-31", known: unknown = null) => ({ tmdbId, popularity, mxReleaseDate, known });
const entry = (tmdbId: number, state: Partial<{ inWatchlist: boolean; watched: boolean }>) => ({ tmdbId, kind: "MOVIE", inWatchlist: false, watched: false, ...state });
const ids = (films: { tmdbId: number }[]) => films.map((item) => item.tmdbId);

describe("pickCartelera", () => {
  it("puts Quiero ver first, then someone you follow, then the popular ones, and skips what you saw", () => {
    const films = [film(1, 90), film(2, 10), film(3, 20, undefined, {}), film(4, 99), film(5, 50)];
    assert.deepEqual(ids(pickCartelera(films, [entry(2, { inWatchlist: true }), entry(4, { watched: true })])), [2, 3, 1, 5]);
  });

  it("keeps five, and still shows tickets when you saw everything", () => {
    assert.equal(pickCartelera([1, 2, 3, 4, 5, 6, 7].map((id) => film(id, id)), []).length, 5);
    assert.deepEqual(ids(pickCartelera([film(1, 1)], [entry(1, { watched: true })])), [1]);
    assert.deepEqual(pickCartelera([], []), []);
  });
});

describe("premiereWeeks", () => {
  it("groups by week under the day most films open, without today or the past", () => {
    const weeks = premiereWeeks(
      [film(1, 1, "2026-12-23"), film(2, 5, "2026-12-31"), film(3, 9, "2026-12-31"), film(4, 3, "2027-01-01"), film(5, 1, "2027-01-07")],
      "2026-12-23",
      [entry(4, { inWatchlist: true })],
    );
    assert.deepEqual(weeks.map((week) => [week.lead, ids(week.items), week.more]), [
      ["2026-12-31", [4, 3, 2], 0],
      ["2027-01-07", [5], 0],
    ]);
  });

  it("caps weeks and films, and says how many are left", () => {
    const busy = [1, 2, 3, 4, 5, 6].map((id) => film(id, id, "2026-12-31"));
    const [first, ...others] = premiereWeeks([...busy, film(7, 1, "2027-01-07")], "2026-12-23", [], { maxWeeks: 1 });
    assert.deepEqual([first?.items.length, first?.more, others.length], [4, 2, 0]);
  });
});

describe("dates on the ticket", () => {
  it("counts the week in theaters and writes the day", () => {
    assert.equal(weeksInTheaters("2026-12-17", "2026-12-23"), "Recién estrenada");
    assert.equal(weeksInTheaters("2026-12-17", "2026-12-24"), "2.ª semana en cines");
    assert.equal(weeksInTheaters("2026-11-05", "2026-12-23"), "7.ª semana en cines");
    assert.equal(formatLongDay("2027-01-28"), "Jueves 28 de enero");
  });
});
