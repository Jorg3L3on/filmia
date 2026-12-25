import "@/lib/test-support/node-async-local-storage";

import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, describe, it } from "node:test";
// eslint-disable-next-line no-restricted-imports -- what these tests compare against
import { refresh, revalidatePath, unstable_cache } from "next/cache";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external.js";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external.js";
import { IncrementalCache } from "next/dist/server/lib/incremental-cache/index.js";
import { getImplicitTags } from "next/dist/server/lib/implicit-tags.js";
import { executeRevalidates } from "next/dist/server/revalidation-utils.js";
import {
  ActionDidRevalidateDynamicOnly,
  ActionDidRevalidateStaticAndDynamic,
} from "next/dist/shared/lib/action-revalidation-kind.js";
import { reorderList, toggleTitleInList } from "@/app/actions/lists";
import { updateStreamingPlatforms } from "@/app/actions/profile";
import { setSeriesStatus, setTitleRating } from "@/app/actions/titles";
import { markNotTonight } from "@/app/actions/tonight";
import { addToWatchlist, clearTitleWatched, markTitleWatched, removeFromWatchlist } from "@/app/actions/watchlist";
import { db, lists } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { refreshAfterSave, refreshAfterSharedWrite } from "@/lib/refresh-after-save";
import { TMDB_CACHE_TAG } from "@/lib/rendering";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

/**
 * FIL-123: Next's own cache and its own bookkeeping for one server, in memory. Pages read shared
 * TMDB data through `unstable_cache`; a save runs like a Server Action and then applies what it
 * asked to expire, the way Next does when the action ends.
 */
const incrementalCache = new IncrementalCache({
  fs,
  dev: false,
  flushToDisk: false,
  minimalMode: false,
  serverDistDir: "/no-build-here",
  requestHeaders: {},
  maxMemoryCacheSize: 10_000_000,
  previewProps: { previewModeId: "", previewModeSigningKey: "", previewModeEncryptionKey: "" },
  prerenderManifest: { version: 4, routes: {}, dynamicRoutes: {}, notFoundRoutes: [], preview: {} },
} as never);

let tmdbCalls = 0;
const loadPoster = unstable_cache(
  async (path: string) => {
    tmdbCalls += 1;
    return `poster of ${path}`;
  },
  ["refresh-after-save-test"],
  { revalidate: 86_400, tags: [TMDB_CACHE_TAG] },
);

/** Someone opens the page: how many TMDB calls it cost. */
const visit = async (path: string) => {
  const before = tmdbCalls;
  const workStore = { page: `${path}/page`, route: path, incrementalCache } as Record<string, unknown>;
  const request = {
    type: "request",
    phase: "render",
    implicitTags: await getImplicitTags(`${path}/page`, path, null),
    url: { pathname: path, search: "" },
  };
  await workAsyncStorage.run(workStore as never, () =>
    workUnitAsyncStorage.run(request as never, () => loadPoster(path)),
  );
  await executeRevalidates(workStore as never);
  return tmdbCalls - before;
};

/** A Server Action of `userId`: what its answer tells the browser to drop. */
const save = async (task: () => unknown, userId: string | null = null, page = "/listas/nueva/page") => {
  const workStore: Record<string, unknown> = { page, route: page, incrementalCache, pendingRevalidatedTags: [] };
  await runAsUser(userId, async () => {
    await task();
    // `runAsUser` copies the options into its own store: read the result from inside.
    Object.assign(workStore, workAsyncStorage.getStore());
  }, { workStore });
  await executeRevalidates(workStore as never);
  return workStore.pathWasRevalidated;
};

const PAGES = ["/", "/diario", "/watchlist", "/listas", "/perfil", "/para-ti", "/titulos/otra-persona"];

/** Everyone's pages hold their TMDB data. */
const warm = async () => {
  for (const path of PAGES) await visit(path);
  for (const path of PAGES) assert.equal(await visit(path), 0, `${path} should be cached`);
};

describe("refreshAfterSave (FIL-123)", () => {
  it("drops every page the browser kept and no shared TMDB data", async () => {
    await warm();
    assert.equal(await save(() => refreshAfterSave()), ActionDidRevalidateStaticAndDynamic);
    for (const path of PAGES) assert.equal(await visit(path), 0, path);
  });

  it("the calls it replaces fail one half each", async () => {
    await warm();
    assert.equal(await save(() => revalidatePath("/perfil")), ActionDidRevalidateStaticAndDynamic);
    assert.equal(await visit("/perfil"), 1, "revalidatePath expires the shared data of /perfil");
    assert.equal(await save(() => refresh()), ActionDidRevalidateDynamicOnly, "refresh keeps prefetched pages");
  });

  it("a write shared with the MCP tools also works in a Route Handler and with no request", async () => {
    await warm();
    await assert.rejects(save(() => refreshAfterSave(), null, "/api/mcp/route"));
    assert.equal(await save(() => refreshAfterSharedWrite(), null, "/api/mcp/route"), undefined);
    assert.doesNotThrow(refreshAfterSharedWrite);
    for (const path of PAGES) assert.equal(await visit(path), 0, path);
  });
});

describeWithDb("one person's save and everyone else's TMDB data (FIL-123)", () => {
  const seed = seeder("t-fil123");
  let userId = "";

  before(async () => {
    userId = await seed.user("Nia");
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("each save refreshes its author's browser and costs the others nothing", async () => {
    const own = async (name: string, kind: "MOVIE" | "SERIES" = "MOVIE") =>
      seed.title(userId, (await seed.film({ name, kind })).catalogId);
    const film = await own("Luz de invernadero");
    const second = await own("Patio sin reloj");
    const series = await own("Ocho domingos", "SERIES");
    const listId = `${userId}-list`;
    await db.insert(lists).values({ id: listId, userId, name: "Lista", kind: "COLLECTION" });
    const form = (fields: Record<string, string>) => {
      const data = new FormData();
      for (const [key, value] of Object.entries(fields)) data.set(key, value);
      return data;
    };
    const saves: [string, () => Promise<unknown>][] = [
      ["marcar vista", () => markTitleWatched(film)],
      ["calificar", () => setTitleRating(film, form({ rating: "8" }))],
      ["quitar del diario", () => clearTitleWatched(film)],
      ["a Quiero ver", () => addToWatchlist(film)],
      ["Ahora no", () => markNotTonight(film)],
      ["fuera de Quiero ver", () => removeFromWatchlist(film)],
      ["a una lista", () => toggleTitleInList(listId, film)],
      ["otra a la lista", () => toggleTitleInList(listId, second)],
      ["reordenar", () => reorderList(listId, [second, film])],
      ["fuera de la lista", () => toggleTitleInList(listId, film)],
      ["estado de la serie", () => setSeriesStatus(series, "WATCHING")],
      ["plataformas", () => updateStreamingPlatforms(form({ streamingPlatforms: "NETFLIX" }))],
    ];
    await warm();
    for (const [name, run] of saves) {
      assert.equal(await save(run, userId), ActionDidRevalidateStaticAndDynamic, name);
      for (const path of PAGES) assert.equal(await visit(path), 0, `${name}: ${path}`);
    }
  });
});
