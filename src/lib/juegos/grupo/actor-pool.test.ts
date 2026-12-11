import "@/lib/test-support/local-db";

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { inArray } from "drizzle-orm";
import { catalog, db, grupoActors } from "@/db";
import { loadActorPool } from "@/lib/juegos/grupo/actor-pool";
import { buildChain, startPartida } from "@/lib/juegos/grupo/core";
import { describeWithDb } from "@/lib/test-support/local-db";

/** FIL-I72-3 · the Actores deck on the local database: catalog cast → cached counts → a chain of people. */
describeWithDb("Mayor o menor en grupo: Actores (FIL-I72-3)", () => {
  const base = 7_200_000;
  const filmIds = [0, 1, 2].map((index) => `MOVIE-t-actores-${index}`);
  const actorIds = Array.from({ length: 30 }, (_, index) => base + index);
  const stale = new Date(Date.now() - 400 * 86_400_000);

  before(async () => {
    // Three films that share the same thirty actors: each is seen three times, over the popularity floor.
    const cast = actorIds.map((id, order) => ({ id, name: `Actor ${id}`, role: "cast", profilePath: `/a${id}.jpg`, order }));
    await db.insert(catalog).values(
      filmIds.map((id, index) => ({
        id,
        tmdbId: base + 100 + index,
        kind: "MOVIE" as const,
        name: `Película de actores ${index}`,
        posterPath: "/p.jpg",
        imdbVotes: 900_000,
        tmdbPeople: cast,
      })),
    );
    await db.insert(grupoActors).values(
      actorIds.map((id, index) => ({
        tmdbId: id,
        name: `Actor ${id}`,
        profilePath: index === 0 ? null : `/a${id}.jpg`,
        movieCount: index === 1 ? 2 : 5 + index * 4, // index 1: too few movies; index 0: no photo
        fetchedAt: index === 2 ? stale : new Date(),
      })),
    );
  });

  after(async () => {
    await db.delete(grupoActors).where(inArray(grupoActors.tmdbId, actorIds));
    await db.delete(catalog).where(inArray(catalog.id, filmIds));
  });

  const deckOf = async (seed: string) => buildChain({ pool: await loadActorPool(150_000, seed), category: "actores", seed, length: 11, minVotes: 150_000 });

  it("deals a deck of people from the cached counts (stale ones still serve when TMDB is out of reach)", async () => {
    const deck = await deckOf("semilla");
    assert.ok(deck.length >= 11, `got ${deck.length}`);
    assert.ok(deck.every((card) => card.person === true && card.id.startsWith("p")));
    const pool = (await loadActorPool(150_000, "semilla")).map((card) => card.id);
    assert.ok(!pool.includes(`p${actorIds[0]}`), "no photo, no card");
    assert.ok(!pool.includes(`p${actorIds[1]}`), "under five movies, no card");
    assert.ok(pool.includes(`p${actorIds[2]}`), "a stale count is kept when it cannot be refreshed");
    assert.ok(deck.every((card) => card.value >= 5));
    assert.deepEqual(deck, await deckOf("semilla"));
  });

  it("starts a partida with only Actores", async () => {
    const setup = { names: ["Ana"], categories: ["actores" as const], length: "corta" as const, fame: "cinefilos" as const, mode: "clasico" as const };
    const state = startPartida({ id: "t", setup, decks: { actores: await deckOf("otra") } });
    assert.deepEqual(state.categories, ["actores"]);
  });
});
