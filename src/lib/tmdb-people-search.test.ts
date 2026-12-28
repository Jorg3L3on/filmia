import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { resolvePersonQuery, roleForDepartment } from "@/lib/person-filmography";
import { getTmdbPersonFilmography, searchTmdbMultiDirectors, searchTmdbPeople } from "@/lib/tmdb";

type Answer = { status?: number; body: unknown };

describe("the Persona search finds anyone by name (FIL-131), and Todos still finds directors TMDB files under Acting (FIL-130)", () => {
  const key = process.env.TMDB_API_KEY;
  const realFetch = globalThis.fetch;
  let asked: string[] = [];
  let close = () => {};

  /** TMDB as a local server: one answer per path, 404 for the rest. */
  const tmdbAnswers = async (answers: Record<string, Answer>) => {
    const server = createServer((request, response) => {
      const path = new URL(request.url ?? "/", "http://tmdb.test").pathname.replace(/^\/3/, "");
      asked.push(path);
      const answer = answers[path] ?? { status: 404, body: { status_message: "not found" } };
      response.writeHead(answer.status ?? 200, { "content-type": "application/json" });
      response.end(JSON.stringify(answer.body));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    close = () => {
      server.closeAllConnections();
      server.close();
    };
    mock.method(globalThis, "fetch", (input: URL, init?: RequestInit) =>
      realFetch(`http://127.0.0.1:${port}${input.pathname}${input.search}`, init),
    );
  };

  const person = (id: number, name: string, known_for_department: string, extra: object = {}) => ({
    id,
    name,
    known_for_department,
    profile_path: `/${id}.jpg`,
    popularity: 10,
    ...extra,
  });
  const film = (id: number, title: string, job: string) => ({
    id,
    media_type: "movie",
    title,
    original_title: title,
    release_date: "1992-08-07",
    job,
  });
  const clint = person(190, "Clint Eastwood", "Acting");
  const scott = person(58225, "Scott Eastwood", "Acting");
  const clintCredits = { cast: [], crew: [film(33, "Unforgiven", "Director"), film(34, "Mystic River", "Director")] };
  const scottCredits = { cast: [{ ...film(35, "Fury", ""), character: "Miles" }], crew: [] };

  beforeEach(() => {
    asked = [];
    process.env.TMDB_API_KEY = "test-tmdb-key";
  });

  afterEach(() => {
    close();
    mock.restoreAll();
    if (key == null) {
      delete process.env.TMDB_API_KEY;
    } else {
      process.env.TMDB_API_KEY = key;
    }
  });

  it("«Clint eastwood» opens Clint Eastwood with what TMDB knows him for, in one call", { timeout: 5000 }, async () => {
    await tmdbAnswers({ "/search/person": { body: { results: [clint] } } });
    const hits = await searchTmdbPeople("Clint eastwood");
    assert.deepEqual(hits, [
      { id: 190, name: "Clint Eastwood", profilePath: "/190.jpg", popularity: 10, department: "Acting" },
    ]);
    const resolved = resolvePersonQuery(hits, "Clint eastwood");
    assert.equal(resolved.kind === "person" ? resolved.hit.id : null, 190);
    assert.deepEqual(asked, ["/search/person"]);
  });

  it("keeps everyone of that name in TMDB's order: actors, directors, cinematographers, writers, composers", { timeout: 5000 }, async () => {
    const found = [
      clint,
      scott,
      person(9, "Jay Eastwood", "Directing"),
      person(11, "Ana Eastwood", "Camera"),
      person(12, "Leo Eastwood", "Writing"),
      person(13, "Mia Eastwood", "Sound"),
      person(14, "Sam Eastwood", "Editing"),
      { id: 15, name: "  ", known_for_department: "Acting" },
    ];
    await tmdbAnswers({ "/search/person": { body: { results: found } } });
    const hits = await searchTmdbPeople("eastwood");
    assert.deepEqual(hits.map((hit) => hit.id), [190, 58225, 9, 11, 12, 13, 14]);
    assert.deepEqual(
      hits.map((hit) => roleForDepartment(hit.department)),
      ["reparto", "reparto", "director", "fotografia", "guion", "musica", "director"],
    );
    const resolved = resolvePersonQuery(hits, "eastwood");
    assert.equal(resolved.kind === "choose" ? resolved.hits.length : 0, 7);
  });

  it("lists at most ten people", { timeout: 5000 }, async () => {
    const many = Array.from({ length: 20 }, (_, index) => person(100 + index, `Tom Número${index}`, "Acting"));
    await tmdbAnswers({ "/search/person": { body: { results: many } } });
    assert.equal((await searchTmdbPeople("tom")).length, 10);
  });

  it("a name nobody has is «no such person»", { timeout: 5000 }, async () => {
    await tmdbAnswers({ "/search/person": { body: { results: [] } } });
    const hits = await searchTmdbPeople("zzqx nobody");
    assert.equal(resolvePersonQuery(hits, "zzqx nobody").kind, "none");
  });

  it("a person opened in a role with nothing in it shows the role where their work is", { timeout: 5000 }, async () => {
    await tmdbAnswers({
      "/person/777": { body: { id: 777, name: "Sam Eastwood", known_for_department: "Editing" } },
      "/person/777/combined_credits": {
        body: { cast: [], crew: [film(40, "Uno", "Editor"), film(41, "Dos", "Screenplay"), film(42, "Tres", "Writer")] },
      },
      "/person/190": { body: { id: 190, name: "Clint Eastwood", known_for_department: "Acting" } },
      "/person/190/combined_credits": {
        body: { cast: [{ ...film(35, "Gran Torino", ""), character: "Walt" }], crew: clintCredits.crew },
      },
    });
    const editor = await getTmdbPersonFilmography(777, "director");
    assert.equal(editor.role, "guion");
    assert.deepEqual(editor.entries.map((entry) => entry.name).sort(), ["Dos", "Tres"]);
    // A role that has work is never swapped, however much more there is elsewhere.
    const actor = await getTmdbPersonFilmography(190, "reparto");
    assert.equal(actor.role, "reparto");
    assert.equal(actor.roles.director, 2);
  });

  const inMulti = (people: object[]) => ({ body: { results: people.map((one) => ({ ...one, media_type: "person" })) } });

  it("Todos: keeps TMDB's order and leaves out the actor who never directed", { timeout: 5000 }, async () => {
    await tmdbAnswers({
      "/search/multi": inMulti([clint, scott, person(9, "Jay Eastwood", "Directing")]),
      "/person/190/combined_credits": { body: clintCredits },
      "/person/58225/combined_credits": { body: scottCredits },
    });
    assert.deepEqual((await searchTmdbMultiDirectors("eastwood")).map((hit) => hit.id), [190, 9]);
  });

  it("Todos: does not look up people the typed words do not name", { timeout: 5000 }, async () => {
    await tmdbAnswers({
      "/search/multi": inMulti([person(31, "Tom Hanks", "Acting"), person(5, "Tom Hooper", "Directing")]),
    });
    assert.deepEqual((await searchTmdbMultiDirectors("tom")).map((hit) => hit.id), [5]);
    assert.deepEqual(asked, ["/search/multi"]);
  });

  it("Todos: keeps the person when the credits lookup fails, instead of saying they do not exist", { timeout: 5000 }, async () => {
    await tmdbAnswers({
      "/search/multi": inMulti([clint]),
      "/person/190/combined_credits": { status: 500, body: { status_message: "boom" } },
    });
    assert.deepEqual((await searchTmdbMultiDirectors("clint eastwood")).map((hit) => hit.id), [190]);
  });

  it("the «Ver filmografía» card of Todos finds him too", { timeout: 5000 }, async () => {
    await tmdbAnswers({
      "/search/multi": {
        body: { results: [{ id: 33, media_type: "movie", title: "Unforgiven" }, { ...clint, media_type: "person" }] },
      },
      "/person/190/combined_credits": { body: clintCredits },
    });
    assert.deepEqual((await searchTmdbMultiDirectors("clint eastwood")).map((hit) => hit.id), [190]);
  });
});
