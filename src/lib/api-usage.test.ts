import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external.js";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external.js";
import { scheduleAfterResponse } from "@/lib/after-response";
import { recordApiCall, setApiUsageWriterForTests, utcDay, type ApiProvider } from "@/lib/api-usage";
import { fetchImdbScore, lookupOmdbScore } from "@/lib/omdb";
import { searchTmdb } from "@/lib/tmdb";

const flush = () => new Promise((resolve) => setImmediate(resolve));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("API usage counter (FIL-I37-2)", () => {
  let calls: { provider: ApiProvider; day: string }[] = [];
  const env = { omdb: process.env.OMDB_API_KEY, tmdb: process.env.TMDB_API_KEY };

  beforeEach(() => {
    calls = [];
    setApiUsageWriterForTests(async (provider, day) => {
      calls.push({ provider, day });
    });
    process.env.OMDB_API_KEY = "test-omdb-key";
    process.env.TMDB_API_KEY = "test-tmdb-key";
  });

  afterEach(() => {
    mock.restoreAll();
    setApiUsageWriterForTests();
    process.env.OMDB_API_KEY = env.omdb;
    process.env.TMDB_API_KEY = env.tmdb;
  });

  it("tmdb.ts keeps running under tsx (tests, scripts): no server-only imports", () => {
    const source = readFileSync(new URL("./tmdb.ts", import.meta.url), "utf8");
    assert.doesNotMatch(source, /from "@\/lib\/(api-usage|after-response|last-active)"/);
    assert.doesNotMatch(source, /from "next\/server"/);
  });

  it("keys the day in UTC", () => {
    assert.equal(utcDay(new Date("2026-10-29T23:30:00-06:00")), "2026-10-30");
  });

  it("counts one OMDb call per network request, refused ones included", async () => {
    const fetchMock = mock.method(globalThis, "fetch", async () => json({ Response: "True", imdbRating: "7.1" }));
    await lookupOmdbScore("tt0000001");
    await lookupOmdbScore("tt0000002");
    fetchMock.mock.mockImplementation(async () => json({ Response: "False", Error: "Request limit reached!" }, 401));
    await assert.rejects(lookupOmdbScore("tt0000003"));
    await flush();
    assert.equal(fetchMock.mock.callCount(), 3);
    assert.deepEqual(
      calls.map((call) => call.provider),
      ["omdb", "omdb", "omdb"],
    );
  });

  it("counts nothing when no request goes out (no key, no id)", async () => {
    const fetchMock = mock.method(globalThis, "fetch", async () => json({}));
    await fetchImdbScore("");
    process.env.OMDB_API_KEY = "";
    await fetchImdbScore("tt0000001");
    await flush();
    assert.equal(fetchMock.mock.callCount(), 0);
    assert.equal(calls.length, 0);
  });

  it("counts nothing when the request never reached TMDB", async () => {
    mock.method(globalThis, "fetch", async () => {
      throw new TypeError("fetch failed");
    });
    await assert.rejects(searchTmdb("Duna", "MOVIE"));
    await flush();
    assert.equal(calls.length, 0);
  });

  it("counts one TMDB call per network request", async () => {
    const fetchMock = mock.method(globalThis, "fetch", async () => json({ results: [] }));
    await searchTmdb("Duna", "MOVIE");
    await searchTmdb("Aftersun", "MOVIE");
    await flush();
    assert.equal(calls.filter((call) => call.provider === "tmdb").length, fetchMock.mock.callCount());
    assert.ok(fetchMock.mock.callCount() >= 2);
  });

  it("a failing counter never breaks the lookup", async () => {
    setApiUsageWriterForTests(async () => {
      throw new Error('relation "ApiUsage" does not exist');
    });
    mock.method(globalThis, "fetch", async () => json({ Response: "True", imdbRating: "8.0", imdbVotes: "1,234" }));
    const { score, answered } = await lookupOmdbScore("tt0000004");
    await flush();
    assert.equal(answered, true);
    assert.equal(score.rating, 8);
  });
});

/** A request whose `after` tasks wait until `respond()`, then all start together, as Next runs them. */
const fakeRequest = () => {
  const tasks: (() => Promise<void>)[] = [];
  const workStore = { afterContext: { after: (task: () => Promise<void>) => tasks.push(task) } };
  return {
    run: <T>(work: () => T): T =>
      workAsyncStorage.run(workStore as never, () => workUnitAsyncStorage.run({ type: "request" } as never, work)),
    respond: () => Promise.all(tasks.splice(0).map((task) => task())),
  };
};

describe("API usage counter: one write per request, not per call (FIL-116)", () => {
  type Write = { provider: ApiProvider; day: string; calls: number };
  let writes: Write[] = [];
  const day = new Date("2026-12-24T12:00:00Z");
  const record = (provider: ApiProvider, times: number, now = day) => {
    for (let index = 0; index < times; index += 1) recordApiCall(provider, now);
  };

  beforeEach(() => {
    writes = [];
    setApiUsageWriterForTests(async (provider, day, calls) => {
      writes.push({ provider, day, calls });
    });
  });

  afterEach(() => setApiUsageWriterForTests());

  it("357 calls in a request are one write of 357, after the response", async () => {
    const request = fakeRequest();
    request.run(() => record("tmdb", 357));
    await flush();
    assert.deepEqual(writes, []);
    await request.respond();
    assert.deepEqual(writes, [{ provider: "tmdb", day: "2026-12-24", calls: 357 }]);
  });

  it("each provider and each UTC day keeps its own count, whenever the write runs", async () => {
    const request = fakeRequest();
    request.run(() => {
      record("tmdb", 2, new Date("2026-12-24T23:59:59Z"));
      record("omdb", 1, new Date("2026-12-24T23:59:59Z"));
      record("tmdb", 3, new Date("2026-12-25T00:00:01Z"));
    });
    await request.respond();
    assert.deepEqual(writes, [
      { provider: "tmdb", day: "2026-12-24", calls: 2 },
      { provider: "omdb", day: "2026-12-24", calls: 1 },
      { provider: "tmdb", day: "2026-12-25", calls: 3 },
    ]);
  });

  it("a call counted while a write is in flight is written once, by its own task", async () => {
    let finishWrite = () => {};
    setApiUsageWriterForTests(async (provider, day, calls) => {
      writes.push({ provider, day, calls });
      if (writes.length === 1) await new Promise<void>((resolve) => (finishWrite = resolve));
    });
    const first = fakeRequest();
    const second = fakeRequest();
    first.run(() => record("tmdb", 5));
    const firstDone = first.respond();
    second.run(() => record("tmdb", 2));
    await second.respond();
    finishWrite();
    await firstDone;
    assert.deepEqual(writes.map((write) => write.calls), [5, 2]);
  });

  it("a request that answers first also writes the counts of one still running", async () => {
    const quick = fakeRequest();
    const slow = fakeRequest();
    slow.run(() => record("tmdb", 4));
    quick.run(() => record("tmdb", 1));
    await quick.respond();
    slow.run(() => record("tmdb", 2));
    await slow.respond();
    assert.deepEqual(writes.map((write) => write.calls), [5, 2]);
  });

  it("a write that fails once is tried again at once", async () => {
    let attempts = 0;
    setApiUsageWriterForTests(async (provider, day, calls) => {
      attempts += 1;
      if (attempts === 1) throw new Error("fetch failed");
      writes.push({ provider, day, calls });
    });
    const request = fakeRequest();
    request.run(() => record("tmdb", 5));
    await request.respond();
    assert.equal(attempts, 2);
    assert.deepEqual(writes.map((write) => write.calls), [5]);
  });

  it("a write that keeps failing leaves with the next task, once", async () => {
    let failing = true;
    setApiUsageWriterForTests(async (provider, day, calls) => {
      if (failing) throw new Error("fetch failed");
      writes.push({ provider, day, calls });
    });
    const request = fakeRequest();
    request.run(() => record("tmdb", 5));
    await request.respond();
    failing = false;
    request.run(() => record("tmdb", 1));
    await request.respond();
    request.run(() => record("tmdb", 1));
    await request.respond();
    assert.deepEqual(writes.map((write) => write.calls), [6, 1]);
  });

  it("calls made by a task that already runs after the response are one write when it ends", async () => {
    // Next starts a task scheduled from inside another at once: `after` here does the same.
    const nested = { afterContext: { after: (task: () => Promise<void>) => void task() } };
    let writesBeforeEnd = -1;
    let late = () => {};
    const inRequest = <T>(work: () => T): T =>
      workAsyncStorage.run(nested as never, () => workUnitAsyncStorage.run({ type: "request" } as never, work));
    inRequest(() =>
      scheduleAfterResponse(async () => {
        for (let index = 0; index < 180; index += 1) {
          record("tmdb", 1);
          await Promise.resolve();
        }
        // Work the task does not wait for: its call is counted after the task ended.
        void new Promise<void>((resolve) => (late = resolve)).then(() => record("tmdb", 1));
        await flush();
        writesBeforeEnd = writes.length;
      }),
    );
    await flush();
    await flush();
    assert.equal(writesBeforeEnd, 0);
    assert.deepEqual(writes.map((write) => write.calls), [180]);
    late();
    await flush();
    assert.deepEqual(writes.map((write) => write.calls), [180, 1]);
  });

  it("a task that fails still writes the calls it made", async () => {
    const request = fakeRequest();
    request.run(() =>
      scheduleAfterResponse(async () => {
        record("tmdb", 3);
        throw new Error("sin red");
      }),
    );
    await assert.rejects(request.respond(), /sin red/);
    assert.deepEqual(writes.map((write) => write.calls), [3]);
  });
});
