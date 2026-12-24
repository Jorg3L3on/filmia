import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq } from "drizzle-orm";
import { catalog, db } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import type { CineFilm } from "@/lib/cine";
import { cineDirectorsOf } from "@/lib/cine-directors";
import { dressCineFilms } from "@/lib/cine-page";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("FIL-100 · una cara por película en Cine, leída de la base", () => {
  const seed = seeder("t-fil-100");
  const watchedAt = new Date("2026-06-01T12:00:00Z");
  const director = { id: 9100001, name: "Clara Montes", role: "director", profilePath: "/c.jpg" };
  const actor = { id: 9100002, name: "Bruno Salas", role: "cast" };
  let owner = "";
  let other = "";
  let premiere: CineFilm;

  const people = async (catalogId: string, tmdbPeople: unknown) => {
    await db.update(catalog).set({ tmdbPeople, tmdbGenres: [{ id: 18, name: "Drama" }] }).where(eq(catalog.id, catalogId));
  };

  before(async () => {
    owner = await seed.user("Cinéfila");
    other = await seed.user("Otra");
    for (const [index, rating] of [9, 8, 10].entries()) {
      const film = await seed.film({ name: `actor-${index}` });
      // He directs and acts in the first one: it still counts once.
      await people(film.catalogId, index === 0 ? [{ ...actor, role: "director" }, actor] : [actor]);
      await seed.title(owner, film.catalogId, { watchedAt, rating });
    }
    for (const index of [0, 1]) {
      const film = await seed.film({ name: `directora-${index}` });
      await people(film.catalogId, [director]);
      await seed.title(owner, film.catalogId, { watchedAt, rating: 10 });
    }
    const saved = await seed.film({ name: "directora-sin-ver" });
    await people(saved.catalogId, [director]);
    await seed.title(owner, saved.catalogId);

    const next = await seed.film({ name: "estreno" });
    await people(next.catalogId, [director, actor]);
    premiere = {
      catalogId: next.catalogId,
      tmdbId: 1,
      name: "Estreno",
      originalName: null,
      year: 2026,
      posterPath: null,
      mxReleaseDate: "2026-12-31",
      status: "upcoming",
      popularity: 1,
      streaming: [],
      directors: cineDirectorsOf([director]),
    };
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("shows the actor with three seen films, and not the director with two", async () => {
    const card = (await dressCineFilms(owner, [premiere])).get(premiere.catalogId);
    assert.equal(card?.known?.name, "Bruno Salas");
    assert.deepEqual(card?.known?.history, { seen: 3, stars: "4.5★" });
    assert.deepEqual(card?.genres, ["Drama"]);
    assert.deepEqual(card?.castNames, ["Bruno Salas"]);
  });

  it("without history of their own, someone else gets the director's face", async () => {
    const card = (await dressCineFilms(other, [premiere])).get(premiere.catalogId);
    assert.equal(card?.known, null);
    assert.equal(card?.face?.name, "Clara Montes");
    assert.equal(card?.face?.history, null);
  });
});
