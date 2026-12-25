import assert from "node:assert/strict";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { getTmdbDetails, getTmdbTrailer, getTmdbWatchProviders, TmdbRequestError } from "@/lib/tmdb";

const isNetworkError = (error: unknown) => error instanceof TmdbRequestError && error.code === "network";

describe("a TMDB call that never answers (FIL-117)", () => {
  const key = process.env.TMDB_API_KEY;
  const realFetch = globalThis.fetch;
  const realTimeout = AbortSignal.timeout;
  let asked: number[] = [];
  let calls = 0;
  let close = () => {};

  /** TMDB as a local server, with a time limit short enough for a test. */
  const tmdbAnswers = async (listener: RequestListener, limitMs = 200) => {
    const server = createServer(listener);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    close = () => {
      server.closeAllConnections();
      server.close();
    };
    mock.method(globalThis, "fetch", (input: URL, init?: RequestInit) => {
      calls += 1;
      return realFetch(`http://127.0.0.1:${port}${input.pathname}${input.search}`, init);
    });
    mock.method(AbortSignal, "timeout", (ms: number) => {
      asked.push(ms);
      return realTimeout.call(AbortSignal, limitMs);
    });
  };

  beforeEach(() => {
    asked = [];
    calls = 0;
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

  it("ends as a network error, asked only once", { timeout: 5000 }, async () => {
    await tmdbAnswers(() => {});
    await assert.rejects(getTmdbWatchProviders(1, "MOVIE"), isNetworkError);
    assert.equal(calls, 1);
    await assert.rejects(getTmdbDetails(1, "MOVIE"), isNetworkError);
    assert.equal(calls, 2);
    assert.deepEqual(asked, [10_000, 10_000]);
  });

  it("covers a body that stops halfway, also asked only once", { timeout: 5000 }, async () => {
    await tmdbAnswers((_request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.write('{"id":1,');
    });
    await assert.rejects(getTmdbWatchProviders(1, "MOVIE"), isNetworkError);
    assert.equal(calls, 1);
  });

  it("leaves the ficha without a trailer instead of failing it", { timeout: 5000 }, async () => {
    await tmdbAnswers(() => {});
    assert.equal(await getTmdbTrailer(1, "MOVIE"), null);
  });

  it("lets a slow answer through", { timeout: 5000 }, async () => {
    await tmdbAnswers((_request, response) => {
      setTimeout(() => {
        response.writeHead(200, { "content-type": "application/json" });
        response.end('{"id":1,"results":{}}');
      }, 20);
    }, 4000);
    assert.deepEqual(await getTmdbWatchProviders(1, "MOVIE"), { id: 1, results: {} });
  });
});
