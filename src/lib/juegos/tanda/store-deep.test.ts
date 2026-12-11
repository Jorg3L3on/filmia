import "@/lib/test-support/node-async-local-storage";

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { closeLocalPg } from "@/db/local-pg";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";
import { epochsOfWeek, TANDA_SIZE } from "@/lib/juegos/tanda/core";
import { openTanda, TandaUnavailableError, type TandaSources } from "@/lib/juegos/tanda/store";
import { weekKeyOf } from "@/lib/juegos/core";
import type { TmdbDiscoverResult } from "@/lib/tmdb";

/** FIL-80 · a big library never leaves the week's tanda empty. */
describeWithDb("La tanda with a big library (FIL-80)", () => {
  const seed = seeder("t-tanda-deep");
  const now = new Date("2026-12-10T20:00:00Z");
  const { main } = epochsOfWeek(weekKeyOf(now));

  type Film = { catalogId: string; tmdbId: number };
  const result = (film: Film, voteCount: number): TmdbDiscoverResult => ({
    tmdbId: film.tmdbId,
    name: `Película ${film.tmdbId}`,
    originalName: null,
    year: 2005,
    posterPath: null,
    backdropPath: null,
    overview: null,
    kind: "MOVIE",
    voteAverage: 7.5,
    voteCount,
    popularity: 50,
    genreIds: [18],
  });
  const films = async (count: number) => {
    const out: Film[] = [];
    for (let index = 0; index < count; index += 1) out.push(await seed.film({ name: `Deep ${index}`, year: 2005 }));
    return out;
  };
  /** Page n (from 1) of a list, by vote count. */
  const pageOf = (list: Film[], page: number) =>
    list.slice((page - 1) * 20, page * 20).map((film, index) => result(film, 50_000 - (page - 1) * 20 - index));

  let owned: Film[] = [];
  let fresh: Film[] = [];

  before(async () => {
    owned = await films(60);
    fresh = await films(20);
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("goes past the epoch's first pages when the library already holds them", async () => {
    const userId = await seed.user("Grande");
    for (const film of owned) await seed.title(userId, film.catalogId, { watchedAt: new Date("2025-01-01T12:00:00Z") });
    const asked: number[] = [];
    const sources: TandaSources = {
      discover: async (options = {}) => {
        if (options.yearFrom !== main.from) return [];
        const page = options.page ?? 1;
        asked.push(page);
        return pageOf([...owned, ...fresh], page);
      },
      related: async () => [],
    };
    const state = await openTanda(userId, now, sources);
    assert.equal(state.cards.length, TANDA_SIZE);
    const ownedIds = new Set(owned.map((film) => film.catalogId));
    assert.ok(state.cards.every((card) => !ownedIds.has(card.catalogId)), "nothing from the library");
    assert.ok(asked.includes(4), "the fourth page was asked");
    assert.ok(!asked.includes(7), "and no deeper than needed");
  });

  it("borrows from the next epoch once the week's runs out", async () => {
    const userId = await seed.user("Agotada");
    for (const film of owned.slice(0, 25)) await seed.title(userId, film.catalogId, { watchedAt: new Date("2025-01-01T12:00:00Z") });
    const sources: TandaSources = {
      // The week's epoch has 25 films, all owned; every other epoch has the fresh ones.
      discover: async (options = {}) =>
        options.yearFrom === main.from ? pageOf(owned.slice(0, 25), options.page ?? 1) : pageOf(fresh, options.page ?? 1),
      related: async () => [],
    };
    const state = await openTanda(userId, now, sources);
    assert.equal(state.cards.length, TANDA_SIZE);
    const freshIds = new Set(fresh.map((film) => film.catalogId));
    assert.ok(state.cards.every((card) => freshIds.has(card.catalogId)));
  });

  it("TMDB failing is not «nothing new»", async () => {
    const userId = await seed.user("Sin red");
    const broken: TandaSources = {
      discover: async () => {
        throw new Error("TMDB down");
      },
      related: async () => [],
    };
    await assert.rejects(openTanda(userId, now, broken), TandaUnavailableError);
    const nothing: TandaSources = { discover: async () => [], related: async () => [] };
    const empty = await openTanda(userId, now, nothing);
    assert.equal(empty.cards.length, 0);
    assert.equal(empty.unavailable, undefined);
  });
});
