import assert from "node:assert/strict";
import { afterEach, before, describe, it, mock } from "node:test";
import { getTmdbPersonFilmography, isMissingInTmdb } from "@/lib/tmdb";

/** FIL-149 (02-12): «nobody has that id» is not «it could not load»: asking again changes nothing. */
describe("a person who does not exist", () => {
  before(() => {
    process.env.TMDB_API_KEY ??= "clave-de-prueba";
  });
  afterEach(() => mock.restoreAll());

  const ask = async (status: number, id: number) => {
    mock.method(globalThis, "fetch", async () => new Response("{}", { status, headers: { "content-type": "application/json" } }));
    return getTmdbPersonFilmography(id, "director").then(
      () => assert.fail("it had to fail"),
      (error: unknown) => error,
    );
  };

  it("is told apart when TMDB has nobody with that id", async () => {
    assert.equal(isMissingInTmdb(await ask(404, 999_999_991)), true);
  });

  it("a failure of TMDB stays a failure that can be tried again", async () => {
    assert.equal(isMissingInTmdb(await ask(401, 999_999_992)), false);
    assert.equal(isMissingInTmdb(new TypeError("Failed to fetch")), false);
  });
});
