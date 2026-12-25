import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(path.resolve(import.meta.dirname, "../../../public/sw.js"), "utf8");
const ORIGIN = "https://filmia.test";

type Rule = { condition: { requestMode?: string }; source: string };
type FakeRequest = { url: string; method: string; mode: string; headers: Headers };
type Browser = {
  /** Has InstallEvent.addRoutes. "rejects": it exists but refuses the rule. */
  routes?: boolean | "rejects";
  /** Has registration.navigationPreload. */
  preload?: boolean;
  /** What an earlier worker left stored in the registration. */
  preloadWasOn?: boolean;
};

/** Runs the real public/sw.js the way a browser does, counting what reaches the server. */
const installWorker = async ({ routes = true, preload = true, preloadWasOn = false }: Browser = {}) => {
  const listeners = new Map<string, (event: unknown) => void>();
  const requests: string[] = [];
  const stored = new Map<string, Response>();
  const rules: Rule[] = [];
  const state = { preload: preload && preloadWasOn, skippedWaiting: false, woken: 0 };

  const fetchFromServer = async (request: FakeRequest) => {
    requests.push(request.url);
    return new Response("ok");
  };
  const cache = {
    addAll: async (paths: string[]) => paths.forEach((item) => stored.set(ORIGIN + item, new Response("ok"))),
    match: async (request: FakeRequest) => stored.get(request.url)?.clone(),
    put: async (request: FakeRequest, response: Response) => void stored.set(request.url, response),
  };
  const self = {
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    skipWaiting: async () => void (state.skippedWaiting = true),
    location: { origin: ORIGIN },
    clients: { claim: async () => undefined },
    registration: preload
      ? {
          navigationPreload: {
            enable: async () => void (state.preload = true),
            disable: async () => void (state.preload = false),
          },
        }
      : {},
  };
  runInNewContext(source, {
    self,
    caches: { open: async () => cache, keys: async () => [], delete: async () => true },
    fetch: fetchFromServer,
    URL,
  });

  const lifecycle = async (type: "install" | "activate", extra: object = {}) => {
    let work: unknown;
    listeners.get(type)?.({ waitUntil: (promise: unknown) => (work = promise), ...extra });
    await work;
  };
  const addRoutes = async (added: Rule | Rule[]) => {
    if (routes === "rejects") throw new TypeError("unsupported rule");
    rules.push(...[added].flat());
  };
  await lifecycle("install", routes ? { addRoutes } : {});
  await lifecycle("activate");

  const open = async (url: string, { method = "GET", mode = "navigate" } = {}) => {
    const request: FakeRequest = { url: ORIGIN + url, method, mode, headers: new Headers() };
    if (rules.some((rule) => rule.source === "network" && rule.condition.requestMode === mode)) {
      return { answeredByWorker: false, response: await fetchFromServer(request) };
    }
    const preloadResponse =
      mode === "navigate" && method === "GET" && state.preload ? fetchFromServer(request) : Promise.resolve();
    let answer: Promise<Response> | undefined;
    state.woken += 1;
    listeners.get("fetch")?.({
      request,
      preloadResponse,
      respondWith: (promise: Promise<Response>) => (answer = promise),
    });
    return { answeredByWorker: Boolean(answer), response: await (answer ?? fetchFromServer(request)) };
  };

  return { open, requests, stored, state };
};

describe("service worker page loads (FIL-120)", () => {
  const browsers: Record<string, Browser> = {
    "with static routes": {},
    "with static routes, updating a worker that left preload on": { preloadWasOn: true },
    "without static routes": { routes: false },
    "without static routes, updating a worker that left preload on": { routes: false, preloadWasOn: true },
    "whose static routes refuse the rule": { routes: "rejects", preloadWasOn: true },
    "without navigation preload": { routes: false, preload: false },
  };

  for (const [name, browser] of Object.entries(browsers)) {
    it(`asks the server once per page load in a browser ${name}`, async () => {
      const worker = await installWorker(browser);
      assert.equal(worker.state.skippedWaiting, true);
      const before = [...worker.stored.keys()];

      for (const [url, method] of [["/", "GET"], ["/watchlist?orden=az", "GET"], ["/login", "POST"]] as const) {
        worker.requests.length = 0;
        const { answeredByWorker } = await worker.open(url, { method });
        assert.deepEqual(worker.requests, [ORIGIN + url]);
        // The browser keeps its own redirects, streaming and «sin conexión» page.
        assert.equal(answeredByWorker, false);
      }
      assert.deepEqual([...worker.stored.keys()], before, "no page may enter Cache Storage");
    });
  }

  it("does not start the worker for a page load when the browser has static routes", async () => {
    const worker = await installWorker();
    await worker.open("/");
    assert.equal(worker.state.woken, 0);
  });

  it("still serves static files from the cache after the first request", async () => {
    const worker = await installWorker();
    worker.requests.length = 0;
    const file = "/_next/static/chunks/app.js";
    for (let i = 0; i < 3; i += 1) {
      const { answeredByWorker } = await worker.open(file, { mode: "no-cors" });
      assert.equal(answeredByWorker, true);
    }
    assert.deepEqual(worker.requests, [ORIGIN + file]);
  });
});
