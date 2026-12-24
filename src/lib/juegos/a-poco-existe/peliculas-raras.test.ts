import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { APE_PLOT_MAX, APE_TITLE_MAX, cleanInvention } from "./core";
import { PELICULAS_RARAS } from "./peliculas-raras";

describe("¿A poco existe?: la lista de películas de verdad", () => {
  it("has enough films for many nights without repeating", () => {
    assert.ok(
      PELICULAS_RARAS.length >= 60,
      `only ${PELICULAS_RARAS.length} films`,
    );
  });

  it("has no film or title twice", () => {
    const ids = new Set(PELICULAS_RARAS.map((film) => film.tmdbId));
    const titles = new Set(
      PELICULAS_RARAS.map((film) => film.title.toLocaleLowerCase("es")),
    );
    assert.equal(ids.size, PELICULAS_RARAS.length);
    assert.equal(titles.size, PELICULAS_RARAS.length);
  });

  it("keeps a TMDB id and a believable year on every film", () => {
    for (const film of PELICULAS_RARAS) {
      assert.ok(Number.isInteger(film.tmdbId) && film.tmdbId > 0, film.title);
      assert.ok(
        Number.isInteger(film.year) && film.year >= 1920 && film.year <= 2026,
        film.title,
      );
    }
  });

  it("writes every film the way a player could have typed it", () => {
    for (const film of PELICULAS_RARAS) {
      assert.ok(
        film.title.length <= APE_TITLE_MAX,
        `${film.title}: title too long`,
      );
      assert.ok(
        film.plot.length <= APE_PLOT_MAX,
        `${film.title}: plot is ${film.plot.length} long`,
      );
      assert.ok(
        film.plot.length >= 60,
        `${film.title}: plot too short to pass for an invention`,
      );
      // The same cleaning a player's text goes through leaves it untouched: one line, no odd spaces.
      assert.deepEqual(
        cleanInvention(film.title, film.plot),
        { title: film.title, plot: film.plot },
        film.title,
      );
      assert.match(
        film.plot,
        /[.!?]$/,
        `${film.title}: plot does not end like a sentence`,
      );
    }
  });
});
