import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FICHA_PEOPLE_LIMIT, FICHA_PLATFORM_LIMIT, fichaAwards, fichaPlatforms, filmiaFicha, isOnMyPlatforms, type FichaCatalogRow } from "@/lib/filmia-lists/ficha";

const offer = (providerId: number, name: string) => ({ providerId, name, logoPath: null, logoUrl: `https://logo/${providerId}` });

const row = (patch: Partial<FichaCatalogRow> = {}): FichaCatalogRow => ({
  tmdbId: 496243,
  kind: "MOVIE",
  name: "Parásitos",
  originalName: "기생충",
  backdropPath: "/back.jpg",
  runtimeMinutes: 132,
  tmdbGenres: [
    { id: 35, name: "Comedia" },
    { id: 53, name: "Suspenso" },
    { id: 18, name: "Drama" },
  ],
  overview: "Una familia pobre se infiltra en la casa de una rica.",
  imdbId: "tt6751668",
  imdbRating: 8.5,
  rtScore: 99,
  metascore: 97,
  awards: "Won 4 Oscars. 310 wins & 269 nominations total",
  tmdbPeople: [
    { id: 1, name: "Bong Joon Ho", role: "director", profilePath: "/bong.jpg" },
    { id: 2, name: "Song Kang-ho", role: "cast", order: 0, character: "Ki-taek", profilePath: "/song.jpg" },
  ],
  ...patch,
});

describe("fichaAwards (FIL-I87-1)", () => {
  it("names the Óscares won and the totals", () => {
    const awards = fichaAwards("Won 4 Oscars. 310 wins & 269 nominations total");
    assert.equal(awards?.headline, "4 Óscares");
    assert.equal(awards?.won, 4);
    assert.equal(awards?.totals, "310 premios y 269 nominaciones en total");
  });

  it("says «Nominada a» when no Óscar was won, and singular for one", () => {
    assert.equal(fichaAwards("Nominated for 1 Oscar. 5 wins & 9 nominations total")?.headline, "Nominada a 1 Óscar");
    assert.equal(fichaAwards("Won 1 Oscar. 1 win & 1 nomination total")?.totals, "1 premio y 1 nominación en total");
  });

  it("keeps only totals without a major award, and nothing for N/A", () => {
    const awards = fichaAwards("5 wins & 2 nominations");
    assert.equal(awards?.headline, null);
    assert.equal(awards?.totals, "5 premios y 2 nominaciones en total");
    assert.equal(fichaAwards("N/A"), null);
    assert.equal(fichaAwards(null), null);
  });
});

describe("fichaPlatforms (FIL-I87-1)", () => {
  it("lists subscriptions first, the person's own first, without add-on channels or repeats", () => {
    const list = fichaPlatforms(
      {
        link: "https://www.themoviedb.org/movie/1/watch?locale=MX",
        flatrate: [offer(337, "Disney Plus"), offer(8, "Netflix"), offer(1825, "HBO Max Amazon Channel"), offer(8, "Netflix")],
        rent: [offer(2, "Apple TV")],
        buy: [],
      },
      ["NETFLIX"],
      { name: "Parásitos", kind: "MOVIE" },
    );
    assert.deepEqual(
      list.map((platform) => [platform.name, platform.mine, platform.rent]),
      [
        ["Netflix", true, false],
        ["Disney+", false, false],
      ],
    );
    assert.ok(list.every((platform) => platform.href));
  });

  it("opens the title itself when Wikidata knows its id", () => {
    const [netflix] = fichaPlatforms({ link: null, flatrate: [offer(8, "Netflix")], rent: [], buy: [] }, [], {
      name: "Roma",
      kind: "MOVIE",
      ids: { NETFLIX: "80240715" },
    });
    assert.match(netflix.href ?? "", /80240715/);
  });

  it("falls back to rent and buy only when nothing is included", () => {
    const list = fichaPlatforms({ link: null, flatrate: [], rent: [offer(2, "Apple TV")], buy: [offer(3, "Google Play Movies")] }, [], {
      name: "Roma",
      kind: "MOVIE",
    });
    assert.deepEqual(
      list.map((platform) => platform.rent),
      [true, true],
    );
  });

  it("caps the logos and is empty without data", () => {
    const many = Array.from({ length: 9 }, (_, i) => offer(100 + i, `Servicio ${i}`));
    assert.equal(fichaPlatforms({ link: null, flatrate: many, rent: [], buy: [] }, [], { name: "X", kind: "MOVIE" }).length, FICHA_PLATFORM_LIMIT);
    assert.deepEqual(fichaPlatforms(null, [], { name: "X", kind: "MOVIE" }), []);
    assert.deepEqual(fichaPlatforms({ link: null, flatrate: [], rent: [], buy: [] }, [], { name: "X", kind: "MOVIE" }), []);
  });
});

describe("filmiaFicha (FIL-I87-1)", () => {
  it("builds every part from a full catalog row", () => {
    const ficha = filmiaFicha(row(), { data: { link: null, flatrate: [offer(8, "Netflix")], rent: [], buy: [] }, platforms: [] });
    assert.equal(ficha.originalName, "기생충");
    assert.equal(ficha.backdropUrl, "https://image.tmdb.org/t/p/w1280/back.jpg");
    assert.equal(ficha.runtime, "2 h 12 min");
    assert.deepEqual(ficha.genres, ["Comedia", "Suspenso"]);
    assert.equal(ficha.imdbHref, "https://www.imdb.com/title/tt6751668/");
    assert.equal(ficha.awards?.headline, "4 Óscares");
    assert.equal(ficha.people[0].detail, "Dirección");
    assert.equal(ficha.people[1].name, "Song Kang-ho");
    assert.equal(ficha.platforms[0].name, "Netflix");
  });

  it("leaves out what is missing: no synopsis, no awards, no people, no platforms", () => {
    const ficha = filmiaFicha(
      row({ overview: "  ", awards: null, tmdbPeople: [], backdropPath: null, runtimeMinutes: null, imdbId: null, originalName: "Parásitos" }),
      { data: null, platforms: [] },
    );
    assert.equal(ficha.overview, null);
    assert.equal(ficha.awards, null);
    assert.deepEqual(ficha.people, []);
    assert.deepEqual(ficha.platforms, []);
    assert.equal(ficha.backdropUrl, null);
    assert.equal(ficha.runtime, null);
    assert.equal(ficha.imdbHref, null);
    assert.equal(ficha.originalName, null, "the original title is hidden when it is the same name");
  });

  it("caps the faces", () => {
    const cast = Array.from({ length: 14 }, (_, i) => ({ id: 10 + i, name: `Actor ${i}`, role: "cast", order: i, profilePath: null }));
    assert.equal(filmiaFicha(row({ tmdbPeople: cast }), { data: null, platforms: [] }).people.length, FICHA_PEOPLE_LIMIT);
  });
});

describe("fichaPlatforms logos (FIL-I87-2)", () => {
  it("uses Filmia's own logo when TMDB sent none", () => {
    const [disney] = fichaPlatforms({ link: null, flatrate: [{ providerId: 337, name: "Disney Plus", logoPath: null, logoUrl: null }], rent: [], buy: [] }, [], {
      name: "Pobres criaturas",
      kind: "MOVIE",
    });
    assert.ok(disney.logoUrl, "Disney+ has a logo");
  });
});

describe("isOnMyPlatforms (FIL-90)", () => {
  const tile = (mine: boolean, rent: boolean) => ({ name: "X", logoUrl: null, href: null, mine, rent });
  it("counts a film included in one of their services", () => {
    assert.equal(isOnMyPlatforms({ platforms: [tile(false, false), tile(true, false)] }), true);
  });
  it("leaves out rent or buy, and services they do not have", () => {
    assert.equal(isOnMyPlatforms({ platforms: [tile(true, true)] }), false);
    assert.equal(isOnMyPlatforms({ platforms: [tile(false, false)] }), false);
    assert.equal(isOnMyPlatforms({ platforms: [] }), false);
  });
});
