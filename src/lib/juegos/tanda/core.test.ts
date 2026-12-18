import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answeredLens,
  corteHeadline,
  dealtLens,
  epochOfTomorrow,
  epochsOfDay,
  mondayOf,
  playedDaysOfWeek,
  tandaDayOf,
  isSeenAnswer,
  parseTandaLens,
  pickTanda,
  TANDA_EPOCHS,
  TANDA_RATING,
  TANDA_SIZE,
  type TandaCandidate,
} from "@/lib/juegos/tanda/core";

const films = (from: number, count: number, genreIds: number[] = [18]): TandaCandidate[] =>
  Array.from({ length: count }, (_, index) => ({ tmdbId: from + index, voteCount: 10_000 - index, genreIds }));

describe("La tanda's deal (FIL-I50-3)", () => {
  it("deals five with the 3 / 1 / 1 mix, none repeated, none excluded (FIL-I80)", () => {
    const popular = films(1, 20);
    // Afines overlap the popular list and the excluded set on purpose.
    const afines = [...films(1, 2), ...films(100, 4)];
    const comodines = [...films(200, 3, [18]), ...films(300, 3, [27])];
    const exclude = new Set([3, 100]);
    const deal = pickTanda({ popular, afines, comodines, exclude, knownGenres: new Set([18]) });
    assert.equal(deal.length, TANDA_SIZE);
    assert.equal(new Set(deal.map((film) => film.tmdbId)).size, TANDA_SIZE);
    assert.ok(deal.every((film) => !exclude.has(film.tmdbId)));
    const bySlot = (slot: string) => deal.filter((film) => film.slot === slot);
    assert.equal(bySlot("p").length, 3);
    assert.equal(bySlot("a").length, 1);
    assert.equal(bySlot("c").length, 1);
    // Comodines prefer a genre the person does not watch.
    assert.ok(bySlot("c").every((film) => film.genreIds?.includes(27)));
    // The afín and the comodín are spread through the deck, not bunched at the end.
    assert.deepEqual(
      deal.map((film) => film.slot),
      ["p", "a", "p", "c", "p"],
    );
  });

  it("a person with no seeds still gets five: the afín becomes popular", () => {
    const deal = pickTanda({ popular: films(1, 30), afines: [], comodines: films(500, 5), exclude: new Set() });
    assert.equal(deal.length, TANDA_SIZE);
    assert.equal(deal.filter((film) => film.slot === "p").length, 4);
  });

  it("never deals a film the person has or was already asked", () => {
    const deal = pickTanda({ popular: films(1, 8), afines: [], comodines: [], exclude: new Set([1, 2, 3, 4, 5]) });
    assert.equal(deal.length, 3);
    assert.ok(deal.every((film) => film.tmdbId > 5));
  });

  it("rotates the epoch daily; the comodín comes from another one (FIL-I80)", () => {
    const today = epochsOfDay("2026-12-17");
    const tomorrow = epochsOfDay("2026-12-18");
    assert.notDeepEqual(today.main, tomorrow.main);
    assert.notDeepEqual(today.main, today.wild);
    assert.ok(TANDA_EPOCHS.includes(today.main));
    // Every epoch comes round within a week of days.
    const week = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19"];
    assert.equal(new Set(week.map((day) => epochsOfDay(day).main)).size, TANDA_EPOCHS.length);
    // «Otra tanda» moves one epoch on per round, so a second round is not the same five again.
    assert.notDeepEqual(epochsOfDay("2026-12-17", 2).main, today.main);
    assert.deepEqual(epochsOfDay("2026-12-17", 3).main, epochsOfDay("2026-12-19").main);
    // Tomorrow's epoch for the Corte, also across a month and a year.
    assert.deepEqual(epochOfTomorrow("2026-12-17"), tomorrow.main);
    assert.deepEqual(epochOfTomorrow("2026-12-31"), epochsOfDay("2027-01-01").main);
  });

  it("the day turns at midnight in Mexico City, not UTC", () => {
    assert.equal(tandaDayOf(new Date("2026-12-18T05:59:00Z")), "2026-12-17");
    assert.equal(tandaDayOf(new Date("2026-12-18T06:01:00Z")), "2026-12-18");
    assert.equal(mondayOf("2026-12-17"), "2026-12-14");
    assert.equal(mondayOf("2026-12-14"), "2026-12-14");
    assert.equal(mondayOf("2026-12-20"), "2026-12-14");
  });
});

describe("La tanda's answers", () => {
  it("writes implied ratings the engine reads, never stars", () => {
    assert.deepEqual(TANDA_RATING, { liked: 8, meh: 4, loved: 10 });
    assert.equal(isSeenAnswer("want"), false);
    assert.equal(isSeenAnswer("no"), false);
    assert.equal(isSeenAnswer("loved"), true);
  });

  it("encodes the day, its week, the slot and whether the answer created the title", () => {
    assert.deepEqual(parseTandaLens(dealtLens("2026-12-17", "a")), {
      week: "2026-12-14",
      day: "2026-12-17",
      slot: "a",
      round: 1,
      answer: null,
      createdTitle: false,
    });
    assert.deepEqual(parseTandaLens(dealtLens("2026-12-17", "c", 3)), {
      week: "2026-12-14",
      day: "2026-12-17",
      slot: "c",
      round: 3,
      answer: null,
      createdTitle: false,
    });
    assert.equal(dealtLens("2026-12-17", "p", 1), "d:2026-12-17|p");
    assert.deepEqual(parseTandaLens(answeredLens("2026-12-17", "loved", true)), {
      week: "2026-12-14",
      day: "2026-12-17",
      slot: null,
      round: 1,
      answer: "loved",
      createdTitle: true,
    });
    assert.equal(corteHeadline(0), "Ninguna esta vez");
    assert.equal(corteHeadline(3), "Viste 3 de 5");
  });

  it("still reads the weekly tandas stored before the daily one", () => {
    assert.deepEqual(parseTandaLens("2026-12-07|c|2"), {
      week: "2026-12-07",
      day: null,
      slot: "c",
      round: 2,
      answer: null,
      createdTitle: false,
    });
    assert.deepEqual(parseTandaLens("2026-12-07|liked|new"), {
      week: "2026-12-07",
      day: null,
      slot: null,
      round: 1,
      answer: "liked",
      createdTitle: true,
    });
    // A Monday's daily key never reads as that Monday's weekly tanda.
    assert.notEqual(dealtLens("2026-12-14", "p"), "2026-12-14|p");
  });

  it("lists the days of the week the person played, for the Corte's seven boxes", () => {
    const lenses = [
      answeredLens("2026-12-14", "no", false),
      answeredLens("2026-12-14", "liked", true),
      dealtLens("2026-12-15", "p"),
      answeredLens("2026-12-16", "want", true),
      answeredLens("2026-12-13", "liked", true),
      answeredLens("2026-12-21", "liked", true),
      "2026-12-14|liked|new",
      null,
    ];
    assert.deepEqual(playedDaysOfWeek(lenses, "2026-12-14"), ["2026-12-14", "2026-12-16"]);
    assert.deepEqual(playedDaysOfWeek([], "2026-12-14"), []);
  });
});

describe("La tanda's spare films (FIL-80)", () => {
  it("other epochs only fill what the day's epoch could not", () => {
    const popular = films(1, 3);
    const spare = films(500, 20).map((film) => ({ ...film, voteCount: 99_999 }));
    const deal = pickTanda({ popular, spare, afines: [], comodines: [], exclude: new Set([2]) });
    assert.equal(deal.length, TANDA_SIZE);
    assert.deepEqual(deal.slice(0, 2).map((film) => film.tmdbId), [1, 3], "the epoch's own first");
    assert.equal(deal.filter((film) => film.tmdbId >= 500).length, 3);
  });
});
