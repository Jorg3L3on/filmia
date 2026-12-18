import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { db, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { getRecentWatched } from "@/lib/history/watched";
import { watchedForKind, watchedDayLabel } from "@/lib/history/watched-view";
import { HISTORY_ROW_SIZE, type RecentWatch } from "@/lib/history/types";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

const watch = (titleId: string, kind: RecentWatch["kind"]): RecentWatch => ({
  titleId,
  kind,
  name: titleId,
  posterPath: null,
  watchedAt: "2026-12-01T12:00:00.000Z",
  rating: null,
});

describe("«Lo último que viste» view helpers (FIL-I81-4)", () => {
  const row = [watch("a", "MOVIE"), watch("b", "SERIES"), watch("c", "MOVIE")];

  it("keeps every watch on Todos", () => {
    assert.deepEqual(watchedForKind(row, "ALL").map((item) => item.titleId), ["a", "b", "c"]);
  });

  it("keeps only films on Películas and only series on Series", () => {
    assert.deepEqual(watchedForKind(row, "MOVIE").map((item) => item.titleId), ["a", "c"]);
    assert.deepEqual(watchedForKind(row, "SERIES").map((item) => item.titleId), ["b"]);
  });

  it("labels the watch day as the Diario does, in UTC", () => {
    assert.equal(watchedDayLabel("2026-12-01T12:00:00.000Z"), "1 dic");
    assert.equal(watchedDayLabel("2025-01-31T12:00:00.000Z"), "31 ene 2025", "another year names it");
  });
});

describeWithDb("getRecentWatched (FIL-I81-4)", () => {
  const seed = seeder("fil-i81-4");
  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("returns the 15 newest dated Diario entries, newest first, with rating and kind", async () => {
    const userId = await seed.user("Vista");
    const other = await seed.user("Otra");
    for (let day = 1; day <= 17; day += 1) {
      const film = await seed.film({ name: `Película ${day}`, kind: day % 2 ? "MOVIE" : "SERIES" });
      await seed.title(userId, film.catalogId, { watchedAt: new Date(Date.UTC(2026, 10, day, 12)), rating: (day % 10) + 1 });
    }
    const queued = await seed.film({ name: "Sin ver" });
    await seed.title(userId, queued.catalogId);
    const game = await seed.film({ name: "Del juego" });
    const gameId = await seed.title(userId, game.catalogId, { watchedAt: new Date(Date.UTC(2026, 11, 30, 12)) });
    await db.update(titles).set({ watchedUndated: true }).where(eq(titles.id, gameId));
    const theirs = await seed.film({ name: "De otra cuenta" });
    await seed.title(other, theirs.catalogId, { watchedAt: new Date(Date.UTC(2026, 11, 31, 12)) });

    const watched = await getRecentWatched(userId);
    assert.equal(watched.length, HISTORY_ROW_SIZE);
    assert.equal(watched[0].name, "Película 17");
    assert.equal(watched[0].kind, "MOVIE");
    assert.equal(watched[0].rating, 8);
    assert.equal(watched[0].watchedAt, "2026-11-17T12:00:00.000Z");
    assert.equal(watched[1].kind, "SERIES");
    assert.equal(watched.at(-1)?.name, "Película 3");
    assert.ok(watched.every((item) => !["Sin ver", "Del juego", "De otra cuenta"].includes(item.name)));
  });

  it("is empty for an account without a Diario", async () => {
    const userId = await seed.user("Nueva");
    assert.deepEqual(await getRecentWatched(userId), []);
  });
});

describe("Buscar's loading silhouettes (FIL-I81-4)", () => {
  it("draws the history rows while Buscar loads", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { SearchBodySkeleton } = await import("@/components/PageSkeletons");
    const html = renderToStaticMarkup(createElement(SearchBodySkeleton));
    assert.match(html, /data-history="cargando"/);
    assert.equal((html.match(/size-16 rounded-full/g) ?? []).length, 7, "one row of faces");
    assert.equal((html.match(/aspect-\[2\/3\]/g) ?? []).length, 14, "two rows of posters");
  });
});
