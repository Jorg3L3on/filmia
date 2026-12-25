import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { inspect } from "node:util";
import { neonConfig } from "@neondatabase/serverless";
import { eq, sql } from "drizzle-orm";
import { YaLosConocias } from "@/components/ficha/vista/YaLosConocias";
import { ProfileYearInFilm } from "@/components/profile/ProfileYearInFilm";
import { catalog, db, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { toDateInput, todayDateInput } from "@/lib/dates";
import { parseThreadPeople } from "@/lib/people/core";
import { loadWatchedFilms } from "@/lib/people/store";
import { loadWatchedBetween } from "@/lib/queries";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";
import type { TmdbPerson } from "@/lib/tmdb-people";
import { loadUniverso } from "@/lib/universo/store";
import { loadFilmEntries } from "@/lib/year-in-film-store";

/**
 * FIL-126 · the ficha, «Tu universo» and «Tu año en cine» read what they show, not the whole library
 * with every column. Every film stores a synopsis and a review nobody reads there, and a long cast.
 */
describeWithDb("What the library pages read (FIL-126)", () => {
  const seed = seeder("t-reads");
  const FILMS = 12;
  const SYNOPSIS = "SINOPSIS-QUE-NADIE-LEE";
  const REVIEW = "RESEÑA-QUE-NADIE-LEE";
  const sameDay = new Date("2026-05-04T12:00:00Z");
  const savedTmdbKey = process.env.TMDB_API_KEY;
  const savedFetch = globalThis.fetch;
  let userId = "";
  const films: Array<{ catalogId: string; tmdbId: number }> = [];

  /** A director and a cast of six per film; 7 is in films 2 and 5, billed sixth. */
  const peopleOf = (index: number): TmdbPerson[] => [
    { id: 1000 + index, name: `Directora ${index}`, role: "director", profilePath: null },
    ...Array.from({ length: 6 }, (_, order): TmdbPerson => {
      const id = order === 5 && (index === 2 || index === 5) ? 7 : 2000 + index * 10 + order;
      return { id, name: `Persona ${id}`, role: "cast", profilePath: null, character: `Papel ${id}`, order };
    }),
  ];

  before(async () => {
    delete process.env.TMDB_API_KEY;
    userId = await seed.user("Lucia", ["NETFLIX"]);
    for (let index = 0; index < FILMS; index += 1) {
      const film = await seed.film({ name: `Película ${index}`, runtime: 100 });
      films.push(film);
      await db.update(catalog).set({ overview: SYNOPSIS, tmdbPeople: peopleOf(index) }).where(eq(catalog.id, film.catalogId));
      await db.insert(titles).values({
        id: `t-reads-${film.catalogId}`,
        userId,
        catalogId: film.catalogId,
        watchedAt: sameDay,
        review: REVIEW,
        rating: index === 5 ? null : index === 2 ? 9 : 6,
      });
    }
  });

  after(async () => {
    globalThis.fetch = savedFetch;
    if (savedTmdbKey === undefined) delete process.env.TMDB_API_KEY;
    else process.env.TMDB_API_KEY = savedTmdbKey;
    await seed.cleanup();
    await closeLocalPg();
  });

  /** Everything the database sent back while `run` was working. */
  const reading = async <T>(run: () => Promise<T>) => {
    const original = neonConfig.fetchFunction;
    let text = "";
    neonConfig.fetchFunction = async (...args: Parameters<typeof fetch>) => {
      const response: Response = await original(...args);
      text += await response.clone().text();
      return response;
    };
    try {
      return { result: await run(), text };
    } finally {
      neonConfig.fetchFunction = original;
    }
  };

  const conocias = (people: TmdbPerson[], catalogId = "otra") =>
    YaLosConocias({ catalogId, peoplePromise: Promise.resolve(people), userIdPromise: Promise.resolve(userId) });
  const seven: TmdbPerson = { id: 7, name: "Siete", role: "cast" };

  it("«Ya los conocías» brings only the films that share someone, however low they are billed", async () => {
    const { result, text } = await reading(() => conocias([seven, { id: 999_999, name: "Nadie", role: "director" }]));
    const shown = inspect(result, { depth: null });
    assert.ok(shown.includes("Película 2") && shown.includes("Película 5"), "both films with them");
    for (const index of [0, 1, 3, 4, 6, 7, 8, 9, 10, 11]) {
      assert.ok(!text.includes(`"Película ${index}"`), `Película ${index} never leaves the database`);
      assert.ok(!text.includes(`Directora ${index}"`), `nor its people (${index})`);
    }
    assert.ok(!text.includes(SYNOPSIS) && !text.includes(REVIEW));
  });

  it("«Ya los conocías» without the film's own people, or with nobody known, shows nothing", async () => {
    assert.equal(await conocias([]), null);
    assert.equal(await conocias([{ id: 999_999, name: "Nadie", role: "director" }]), null);
    assert.equal(await conocias([{ id: 1003, name: "Directora 3", role: "director" }], films[3]!.catalogId), null, "itself does not count");
  });

  it("films stored without people, or with something that is not a list, are skipped", async () => {
    const odd = [films[0]!, films[1]!].map((film) => film.catalogId);
    await db.update(catalog).set({ tmdbPeople: [] }).where(eq(catalog.id, odd[0]!));
    await db.update(catalog).set({ tmdbPeople: sql`'null'::jsonb` }).where(eq(catalog.id, odd[1]!));
    try {
      assert.ok(inspect(await conocias([seven]), { depth: null }).includes("Película 2"));
      assert.equal((await loadUniverso(userId, "summary")).universo.films, FILMS);
    } finally {
      for (const index of [0, 1]) await db.update(catalog).set({ tmdbPeople: peopleOf(index) }).where(eq(catalog.id, odd[index]!));
    }
  });

  it("the universe reads the first four of the cast and no other column", async () => {
    const { result, text } = await reading(() => loadUniverso(userId, "summary"));
    assert.equal(result.universo.films, FILMS);
    assert.equal(result.universo.people, FILMS * 5, "a director and four of the cast per film");
    assert.ok(text.includes("Persona 2003") && !text.includes("Persona 2004"), "billed fifth: not read");
    assert.ok(!text.includes(SYNOPSIS) && !text.includes(REVIEW));
  });

  it("the next film to close an island does not read the library again", async () => {
    // Directora 0 made three films: one seen, two to go.
    const credit = (id: number, day: string) => ({ id, media_type: "movie", title: `Suya ${id}`, job: "Director", release_date: day, vote_count: 900, vote_average: 8 });
    globalThis.fetch = (async (input: string | URL | Request) => {
      const { pathname } = new URL(input instanceof Request ? input.url : String(input));
      const own = pathname.includes("/person/1000");
      const crew = own ? [credit(films[0]!.tmdbId, "2001-01-01"), credit(1, "2002-01-01"), credit(2, "2003-01-01")] : [];
      return Response.json(pathname.endsWith("/combined_credits") ? { id: 1000, cast: [], crew } : { id: 1000, name: "Directora 0" });
    }) as typeof fetch;
    process.env.TMDB_API_KEY = "test-key";
    try {
      const { result, text } = await reading(() => loadUniverso(userId, "summary"));
      assert.equal(result.closest?.left, 2);
      assert.equal(result.closest?.next?.name, "Suya 1", "the first one not seen");
      assert.equal(text.split('"Película 3"').length - 1, 1, "each film of the library comes once");
      assert.ok(!text.includes(SYNOPSIS));
    } finally {
      globalThis.fetch = savedFetch;
      delete process.env.TMDB_API_KEY;
    }
  });

  it("the game's Corte still leaves its own films out and gets the people of the rest", async () => {
    const own = films.slice(0, 2).map((film) => film.catalogId);
    const { result, text } = await reading(() => loadWatchedFilms(userId, own));
    assert.deepEqual(result.map(({ film }) => film.id).sort(), films.slice(2).map((film) => film.catalogId).sort());
    assert.ok(result.every(({ film }) => parseThreadPeople(film.tmdbPeople).length === 5));
    assert.ok(!text.includes(SYNOPSIS) && !text.includes(REVIEW));
  });

  it("«Tu año en cine» gets the same entries as the diary, without the rest of the row", async () => {
    const today = todayDateInput();
    const undated = await seed.film({ name: "Sin fecha" });
    await db.insert(titles).values({ id: `t-reads-${undated.catalogId}`, userId, catalogId: undated.catalogId, watchedAt: new Date(`${today}T12:00:00Z`), watchedUndated: true, impliedRating: 8 });
    const newYear = await seed.film({ name: "Primero de enero", kind: "SERIES", genres: ["Drama", "Comedia"] });
    const jan1 = new Date(`${today.slice(0, 4)}-01-01T00:00:00Z`);
    await seed.title(userId, newYear.catalogId, { watchedAt: jan1, rating: 7 });
    const eve = await seed.film({ name: "Nochevieja" });
    await seed.title(userId, eve.catalogId, { watchedAt: new Date(jan1.getTime() - 1) });

    const diary = await loadWatchedBetween(userId, jan1);
    const entries = await loadFilmEntries(userId, jan1);
    assert.deepEqual(
      entries.map(({ id, name, kind, rating, runtimeMinutes, posterPath, watchedAt }) => [id, name, kind, rating, runtimeMinutes, posterPath, String(watchedAt).slice(0, 10)]),
      diary.map((row) => [row.id, row.name, row.kind, row.rating, row.runtimeMinutes, row.posterPath, toDateInput(row.watchedAt)]),
    );
    const names = entries.map((entry) => entry.name);
    assert.ok(names.includes("Primero de enero") && !names.includes("Nochevieja") && !names.includes("Sin fecha"));
    assert.deepEqual(entries.find((entry) => entry.name === "Primero de enero")?.genres, ["Drama", "Comedia"]);

    const { text } = await reading(() => runAsUser(userId, () => ProfileYearInFilm()));
    assert.ok(text.includes("Primero de enero"));
    assert.ok(!text.includes(SYNOPSIS) && !text.includes(REVIEW) && !text.includes("Directora"));
  });
});
