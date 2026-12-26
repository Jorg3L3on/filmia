import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { resolveDirectorQuery } from "@/lib/person-filmography";
import { searchTmdbDirectors, searchTmdbMultiDirectors } from "@/lib/tmdb";

type Answer = { status?: number; body: unknown };

describe("the Director search finds people TMDB files under Acting (FIL-130)", () => {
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

  it("«Clint eastwood» opens Clint Eastwood, though TMDB knows him for Acting", { timeout: 5000 }, async () => {
    await tmdbAnswers({
      "/search/person": { body: { results: [clint] } },
      "/person/190/combined_credits": { body: clintCredits },
    });
    const hits = await searchTmdbDirectors("Clint eastwood");
    assert.deepEqual(hits, [{ id: 190, name: "Clint Eastwood", profilePath: "/190.jpg", popularity: 10 }]);
    const resolved = resolveDirectorQuery(hits, "Clint eastwood");
    assert.equal(resolved.kind === "person" ? resolved.hit.id : null, 190);
  });

  it("keeps TMDB's order and leaves out the actor who never directed", { timeout: 5000 }, async () => {
    await tmdbAnswers({
      "/search/person": { body: { results: [clint, scott, person(9, "Jay Eastwood", "Directing")] } },
      "/person/190/combined_credits": { body: clintCredits },
      "/person/58225/combined_credits": { body: scottCredits },
    });
    assert.deepEqual((await searchTmdbDirectors("eastwood")).map((hit) => hit.id), [190, 9]);
  });

  it("does not look up people the typed words do not name", { timeout: 5000 }, async () => {
    await tmdbAnswers({
      "/search/person": { body: { results: [person(31, "Tom Hanks", "Acting"), person(5, "Tom Hooper", "Directing")] } },
    });
    assert.deepEqual((await searchTmdbDirectors("tom")).map((hit) => hit.id), [5]);
    assert.deepEqual(asked, ["/search/person"]);
  });

  it("a name nobody has is still «no such director»", { timeout: 5000 }, async () => {
    await tmdbAnswers({ "/search/person": { body: { results: [] } } });
    const hits = await searchTmdbDirectors("zzqx nobody");
    assert.equal(resolveDirectorQuery(hits, "zzqx nobody").kind, "none");
  });

  it("keeps the person when the credits lookup fails, instead of saying they do not exist", { timeout: 5000 }, async () => {
    await tmdbAnswers({
      "/search/person": { body: { results: [clint] } },
      "/person/190/combined_credits": { status: 500, body: { status_message: "boom" } },
    });
    assert.deepEqual((await searchTmdbDirectors("clint eastwood")).map((hit) => hit.id), [190]);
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
