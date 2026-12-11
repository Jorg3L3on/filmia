import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ACTOR_FETCH_CAP,
  ACTOR_MIN_APPEARANCES,
  actorCandidate,
  actorsSeen,
  actorsToFetch,
  countActedMovies,
  type ActorSeen,
  type StoredActor,
} from "@/lib/juegos/grupo/actors";
import { buildChain, GRUPO_CATEGORIES, formatMovieCount, type GrupoCandidate } from "@/lib/juegos/grupo/core";

const today = "2026-12-10";
const movie = (id: number, date: string, extra: object = {}) => ({
  id,
  media_type: "movie",
  title: `Película ${id}`,
  original_title: `Película ${id}`,
  release_date: date,
  poster_path: `/${id}.jpg`,
  vote_count: 500,
  character: "Alguien",
  ...extra,
});

describe("countActedMovies", () => {
  it("counts released movies as an actor and leaves out everything else", () => {
    const credits = {
      cast: [
        movie(1, "2001-05-01"),
        movie(2, "2010-05-01"),
        movie(3, "2030-01-01"), // not released yet
        movie(4, "2012-05-01", { character: "Himself" }),
        movie(5, "2012-05-01", { character: "Herself (archive footage)" }),
        movie(6, "2012-05-01", { character: "Mouse (voice) (uncredited)" }),
        movie(7, "2012-05-01", { genre_ids: [99] }), // documentary
        movie(8, "2012-05-01", { vote_count: 3 }), // too obscure: shorts, hobby films
        movie(1, "2001-05-01"), // the same movie credited twice
        { id: 9, media_type: "tv", name: "Serie", first_air_date: "2005-01-01", vote_count: 900, character: "X" },
        movie(10, "2015-05-01", { video: true }),
      ],
      crew: [movie(11, "2011-01-01", { job: "Director" })],
    };
    assert.equal(countActedMovies(credits as never, today), 2);
  });

  it("is zero for a person with no cast credits", () => {
    assert.equal(countActedMovies({ crew: [movie(1, "2001-01-01", { job: "Director" })] } as never, today), 0);
    assert.equal(countActedMovies({} as never, today), 0);
  });
});

describe("actorsSeen", () => {
  const row = (...people: object[]) => people;
  const actor = (id: number, name: string, extra: object = {}) => ({ id, name, role: "cast", ...extra });

  it("counts the films each cast member is in and drops people seen once", () => {
    const seen = actorsSeen([
      row(actor(1, "Ana", { profilePath: null }), actor(2, "Beto")),
      row(actor(1, "Ana", { profilePath: "/ana.jpg" }), { id: 3, name: "Dir", role: "director" }),
      row(actor(1, "Ana"), actor(1, "Ana"), actor(2, "Beto")),
      "garbage",
      null,
      row({ id: "x", name: "Mal", role: "cast" }, { id: 4, name: " ", role: "cast" }),
    ]);
    assert.deepEqual(
      seen.map((person) => [person.id, person.appearances]),
      [
        [1, 3],
        [2, 2],
      ],
    );
    assert.equal(seen[0]!.profilePath, "/ana.jpg");
    assert.ok(seen.every((person) => person.appearances >= ACTOR_MIN_APPEARANCES));
  });
});

describe("actorsToFetch", () => {
  const shortlist: ActorSeen[] = Array.from({ length: 100 }, (_, index) => ({ id: index + 1, name: `P${index}`, profilePath: "/p.jpg", appearances: 5 }));
  const now = new Date("2026-12-10T12:00:00Z");
  const stored = (id: number, daysAgo: number): StoredActor => ({
    tmdbId: id,
    name: `P${id}`,
    profilePath: "/p.jpg",
    movieCount: 20,
    fetchedAt: new Date(now.getTime() - daysAgo * 86_400_000),
  });

  it("asks for people with no count first, then stale ones, never more than the cap", () => {
    const todo = actorsToFetch(shortlist, [stored(1, 10), stored(2, 400)], "seed", now);
    assert.equal(todo.length, ACTOR_FETCH_CAP);
    assert.ok(!todo.some((person) => person.id === 1), "a fresh count is not asked again");
    assert.ok(!todo.some((person) => person.id === 2), "missing people come before stale ones");
  });

  it("asks for stale ones when nobody is missing, and is the same for the same seed", () => {
    const all = shortlist.map((person) => stored(person.id, person.id === 7 ? 400 : 5));
    assert.deepEqual(actorsToFetch(shortlist, all, "a", now).map((person) => person.id), [7]);
    assert.deepEqual(actorsToFetch(shortlist, [], "a", now), actorsToFetch(shortlist, [], "a", now));
    assert.notDeepEqual(actorsToFetch(shortlist, [], "a", now), actorsToFetch(shortlist, [], "b", now));
  });
});

describe("la categoría Actores", () => {
  const category = GRUPO_CATEGORIES.actores;
  const pool: GrupoCandidate[] = Array.from({ length: 80 }, (_, index) =>
    actorCandidate({ tmdbId: index + 1, name: `Actor ${index + 1}`, profilePath: `/a${index + 1}.jpg`, movieCount: 5 + ((index * 7) % 60) }),
  );

  it("shows persons: count as the number, a photo, never a film's value", () => {
    assert.equal(category.subject, "person");
    assert.equal(category.valueOf(pool[0]!), 5);
    assert.equal(category.format(1), "1 película");
    assert.equal(formatMovieCount(42), "42 películas");
    assert.equal(category.difference(10, 16), "6 películas más");
    assert.equal(category.difference(16, 10), "6 películas menos");
    // A film (no `person`) has no actor number, and a person has no box office.
    assert.equal(category.valueOf({ ...pool[0]!, person: false, movieCount: null }), null);
    assert.equal(GRUPO_CATEGORIES.taquilla.valueOf({ ...pool[0]!, revenueUsd: null }), null);
  });

  it("chains people with no IMDb votes, flagged as persons, with no pair too close or too far", () => {
    const chain = buildChain({ pool, category: "actores", seed: "s", length: 21, minVotes: 150_000 });
    assert.equal(chain.length, 21);
    assert.ok(chain.every((card) => card.person === true && card.id.startsWith("p")));
    assert.equal(new Set(chain.map((card) => card.id)).size, chain.length);
    for (let index = 1; index < chain.length; index += 1) {
      const [a, b] = [chain[index - 1]!.value, chain[index]!.value];
      assert.ok(!category.isTooClose(a, b), `${a} vs ${b} too close`);
      assert.ok(!category.isTooFar(a, b), `${a} vs ${b} too far`);
    }
    assert.deepEqual(chain, buildChain({ pool, category: "actores", seed: "s", length: 21, minVotes: 150_000 }));
  });
});
