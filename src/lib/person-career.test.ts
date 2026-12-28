import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  careerCountLine,
  careerFilms,
  careerLabel,
  careerStart,
  careerWall,
  oscarFilms,
  originLine,
  seeAllLabel,
  seenLine,
  splitName,
  wallTitle,
  type WallFilter,
  type WallSort,
 portraitTone,
} from "./person-career";
import type { FilmographyEntry } from "./person-filmography";
import { PENDING_FACTS, type SearchResultFacts } from "./search-result-facts";

const entry = (tmdbId: number, year: number | null, votes = 100, patch: Partial<FilmographyEntry> = {}): FilmographyEntry => ({
  tmdbId,
  kind: "MOVIE",
  name: `Film ${tmdbId}`,
  originalName: null,
  year,
  posterPath: null,
  backdropPath: null,
  overview: null,
  character: null,
  date: year ? `${year}-06-01` : null,
  votes,
  aside: null,
  ...patch,
});
const facts = (patch: Partial<SearchResultFacts>): SearchResultFacts => ({ ...PENDING_FACTS, pending: false, ...patch });

// Newest first, as the filmography comes.
const data = { entries: [entry(3, 2024, 900), entry(2, 2019, 500), entry(1, 2007, 5)], upcoming: [entry(4, 2027), entry(5, null)] };
const films = careerFilms(data);
const ids = (list: readonly { entry: FilmographyEntry }[]) => list.map((film) => film.entry.tmdbId);
const today = "2026-12-23";

describe("careerFilms", () => {
  it("goes oldest to newest, then what is coming", () => assert.deepEqual(ids(films), [1, 2, 3, 4, 5]));
});

describe("careerStart", () => {
  it("opens on what waits in Quiero ver, else the best known unseen", () => {
    assert.equal(careerStart(films, () => null), 2);
    assert.equal(careerStart(films, (film) => (film.tmdbId === 1 ? "watchlist" : null)), 0);
    assert.equal(careerStart(films, (film) => (film.tmdbId === 3 ? "watched" : null)), 1);
  });
  it("opens on the next release when all is seen, else on the latest", () => {
    assert.equal(careerStart(films, () => "watched"), 3);
    assert.equal(careerStart(films.slice(0, 3), () => "watched"), 2);
    assert.equal(careerStart([], () => null), 0);
  });
  it("a saved release does not beat a film you can watch now", () =>
    assert.equal(careerStart(films, (film) => (film.tmdbId === 4 ? "watchlist" : null)), 2));
});

describe("careerLabel", () => {
  const base = { status: null, watchedOn: null, isStart: false, seen: 1, today } as const;
  it("says where each film stands", () => {
    const film = films[1]!;
    assert.equal(careerLabel(film, base), "Te falta verla");
    assert.equal(careerLabel(film, { ...base, status: "watchlist" }), "En tu Quiero ver");
    assert.equal(careerLabel(film, { ...base, status: "watchlist", isStart: true }), "Sigue con");
    assert.equal(careerLabel(film, { ...base, isStart: true, seen: 0 }), "Empieza por");
    assert.equal(careerLabel(film, { ...base, status: "watched" }), "Ya la viste");
    assert.equal(careerLabel(film, { ...base, status: "watched", watchedOn: "2026-10-18" }), "La viste el 18 de octubre");
    assert.equal(careerLabel(film, { ...base, status: "watched", watchedOn: "2024-01-02" }), "La viste el 2 de enero de 2024");
  });
  it("speaks of releases by date", () => {
    assert.equal(careerLabel(films[3]!, base), "Se estrena el 1 de junio de 2027");
    assert.equal(careerLabel(films[4]!, base), "En camino");
    assert.equal(careerLabel(films[3]!, { ...base, isStart: true }), "Lo próximo");
  });
});

describe("the counters", () => {
  const movies = { movies: 7, series: 0 };
  it("counts what you have seen", () => {
    assert.equal(seenLine(2, 7, movies), "2 de 7 vistas");
    assert.equal(seenLine(0, 7, movies), "Aún no has visto ninguna");
    assert.equal(seenLine(7, 7, movies), "Viste sus 7 películas");
    assert.equal(seenLine(3, 3, { movies: 0, series: 3 }), "Viste sus 3 series");
    assert.equal(seenLine(2, 9, { movies: 5, series: 4 }), "2 de 9 vistos");
    assert.equal(seenLine(9, 9, { movies: 5, series: 4 }), "Viste sus 9 títulos");
    assert.equal(seenLine(1, 1, { movies: 1, series: 0 }), "Ya la viste");
    assert.equal(seenLine(0, 0, { movies: 0, series: 0 }), null);
  });

  it("the numbers of the line add up to the one on «Ver las N» (FIL-149)", () => {
    const career = { ...data, movies: 5, series: 0 };
    assert.equal(careerCountLine(2, career), "2 de 3 vistas · 2 por estrenarse");
    assert.equal(seeAllLabel(careerFilms(data)), "Ver las 5");
    assert.equal(careerCountLine(1, { ...career, upcoming: [], movies: 3 }), "1 de 3 vistas");
    assert.equal(careerCountLine(0, { entries: [], upcoming: data.upcoming, movies: 2, series: 0 }), "2 por estrenarse");
  });
  it("names the wall's button", () => {
    assert.equal(seeAllLabel(films), "Ver las 5");
    assert.equal(seeAllLabel(careerFilms({ entries: [entry(1, 2000), entry(2, 1999, 1, { kind: "SERIES" })], upcoming: [] })), "Ver los 2");
    assert.equal(seeAllLabel(films.slice(0, 1)), "Ver todo");
  });
});

describe("the name", () => {
  it("cuts before the family name, with its particles and suffixes", () => {
    assert.deepEqual(splitName("Robert Eggers"), ["Robert", "Eggers"]);
    assert.deepEqual(splitName("Guillermo del Toro"), ["Guillermo", "del Toro"]);
    assert.deepEqual(splitName("Robert Downey Jr."), ["Robert", "Downey Jr."]);
    assert.deepEqual(splitName("Lars von Trier"), ["Lars", "von Trier"]);
    assert.deepEqual(splitName("Zendaya"), ["Zendaya"]);
    assert.deepEqual(splitName("Anya Taylor-Joy"), ["Anya", "Taylor-Joy"]);
  });
  it("only uses the family name alone when it is safe", () => {
    assert.equal(wallTitle({ name: "Robert Eggers", placeOfBirth: "New York City, New York, USA" }), "Todo Eggers");
    assert.equal(wallTitle({ name: "Bong Joon Ho", placeOfBirth: "Daegu, South Korea" }), "Todo Bong Joon Ho");
    assert.equal(wallTitle({ name: "Robert Eggers", placeOfBirth: null }), "Todo Robert Eggers");
    assert.equal(wallTitle({ name: "Zendaya", placeOfBirth: "Oakland, California, USA" }), "Todo Zendaya");
  });
  it("joins place and years with only what there is", () => {
    assert.equal(originLine({ placeOfBirth: "New York City, New York, USA", birthday: "1983-07-07" }), "New York City, 1983");
    assert.equal(originLine({ placeOfBirth: "South Shields, England", birthday: "1937-11-30", deathday: "2025-06-26" }), "South Shields, 1937 – 2025");
    assert.equal(originLine({ birthday: "1983-07-07" }), "1983");
    assert.equal(originLine({}), null);
  });
});

describe("oscarFilms", () => {
  it("groups by film, what they won first", () => {
    const row = (year: number, title: string, categoryEs: string) => ({ key: `${year}:${title}:${categoryEs}`, year, title, categoryEs, tmdbId: null, posterPath: null });
    const grouped = oscarFilms({
      wins: [row(2024, "Oppenheimer", "Película"), row(2024, "Oppenheimer", "Dirección")],
      nominated: [row(2024, "Oppenheimer", "Guion adaptado"), row(2018, "Dunkerque", "Película")],
      nominations: 4,
    });
    assert.deepEqual(grouped.map((film) => [film.title, film.awards.map((award) => award.won)]), [
      ["Oppenheimer", [true, true, false]],
      ["Dunkerque", [false]],
    ]);
  });
});

describe("careerWall", () => {
  const known: Record<number, SearchResultFacts> = {
    1: facts({ runtimeMinutes: 27, onMine: false, imdbRating: 6 }),
    2: facts({ runtimeMinutes: 109, onMine: true, imdbRating: 7.4, affinity: { level: "alta", label: "", lowConfidence: false } }),
    3: facts({ runtimeMinutes: 132, onMine: false, imdbRating: 7.1 }),
  };
  const wall = (filter: WallFilter, sort: WallSort = "mine", shorts = true) =>
    careerWall(films, {
      filter,
      sort,
      shorts,
      statusOf: (film) => (film.tmdbId === 3 ? "watched" : null),
      factsOf: (film) => known[film.tmdbId] ?? null,
    });
  it("puts your platforms first, newest first in each group", () => {
    const { sections, counts } = wall("all");
    assert.deepEqual(sections.map((section) => [section.title, ids(section.films)]), [
      ["En mis plataformas", [2]],
      ["Las demás", [5, 4, 3, 1]],
    ]);
    assert.deepEqual(counts, { all: 5, mine: 1, seen: 1, unseen: 2, upcoming: 2 });
  });
  it("has no headings when there is a single group", () => {
    assert.deepEqual(wall("mine").sections.map((section) => [section.title, ids(section.films)]), [[null, [2]]]);
    assert.deepEqual(wall("seen").sections.map((section) => [section.title, ids(section.films)]), [[null, [3]]]);
  });
  it("sorts", () => {
    const order = (sort: WallSort) => ids(wall("all", sort).sections[0]!.films);
    assert.deepEqual(order("recent"), [5, 4, 3, 2, 1]);
    assert.deepEqual(order("oldest"), [1, 2, 3, 4, 5]);
    assert.deepEqual(order("imdb"), [2, 3, 1, 5, 4]);
    assert.deepEqual(order("taste"), [2, 3, 1, 5, 4]);
  });
  it("can leave the shorts out, and draws nothing for an empty filter", () => {
    assert.equal(wall("all", "mine", false).total, 4);
    const none = careerWall(films.slice(0, 1), { filter: "upcoming", sort: "mine", shorts: true, statusOf: () => null, factsOf: () => null });
    assert.deepEqual([none.total, none.sections.length, none.checking], [0, 0, 1]);
  });
});

describe("portraitTone", () => {
  it("a black studio photo melts into the page; a light one is dimmed, the lighter the more", () => {
    assert.deepEqual(portraitTone(0.01), { tone: "dark", brightness: 1.04 });
    assert.deepEqual(portraitTone(0.92), { tone: "light", brightness: 0.66 });
    assert.equal(portraitTone(0.6).brightness, 0.78);
    assert.ok(portraitTone(0.21).brightness <= 0.88);
  });
  it("an unread photo is treated as a light one", () => {
    assert.equal(portraitTone(null).tone, "light");
  });
});
