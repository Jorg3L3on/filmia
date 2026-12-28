import "@/lib/test-support/node-async-local-storage";

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, asc, eq } from "drizzle-orm";
import { markTitleWatched, undoMarkWatched } from "@/app/actions/watchlist";
import { db, listItems, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { WATCHLIST_SLUG } from "@/lib/lists";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("markTitleWatched from the diary (FIL-27)", () => {
  const seed = seeder("t-diary");
  let userId = "";

  const saved = async (titleId: string) => {
    const row = await db.query.titles.findFirst({
      where: eq(titles.id, titleId),
      columns: { rating: true, review: true, platform: true, watchedAt: true },
    });
    assert.ok(row);
    return row;
  };

  before(async () => {
    userId = await seed.user("Nia");
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("keeps rating and review when the diary form only sends watchedAt", async () => {
    const film = await seed.film({ name: "Luz de invernadero" });
    const titleId = await seed.title(userId, film.catalogId, {
      rating: 8,
      watchedAt: new Date("2026-09-01T12:00:00.000Z"),
    });
    await db
      .update(titles)
      .set({ review: "Una tarde larga", platform: "NETFLIX" })
      .where(eq(titles.id, titleId));
    await seed.queue(userId, film.catalogId);

    const formData = new FormData();
    formData.set("watchedAt", "2026-10-20");

    await runAsUser(userId, () => markTitleWatched(titleId, formData));

    const row = await saved(titleId);
    assert.deepEqual(
      {
        rating: row.rating,
        review: row.review,
        platform: row.platform,
        watchedAt: row.watchedAt?.toISOString() ?? null,
      },
      {
        rating: 8,
        review: "Una tarde larga",
        platform: "NETFLIX",
        watchedAt: "2026-10-20T12:00:00.000Z",
      },
    );

    const watchlist = await seed.listOf(userId, WATCHLIST_SLUG);
    const queued = await db.query.listItems.findFirst({
      where: and(eq(listItems.listId, watchlist.id), eq(listItems.catalogId, film.catalogId)),
    });
    assert.equal(queued, undefined);
  });

  it("clears rating and review when those fields are present and empty", async () => {
    const film = await seed.film({ name: "Patio sin reloj" });
    const titleId = await seed.title(userId, film.catalogId, {
      rating: 6,
      watchedAt: new Date("2026-09-02T12:00:00.000Z"),
    });
    await db.update(titles).set({ review: "Nota que se borra" }).where(eq(titles.id, titleId));

    const formData = new FormData();
    formData.set("watchedAt", "2026-10-21");
    formData.set("rating", "");
    formData.set("review", "");

    await runAsUser(userId, () => markTitleWatched(titleId, formData));

    const row = await saved(titleId);
    assert.equal(row.rating, null);
    assert.equal(row.review, null);
    assert.equal(row.watchedAt?.toISOString(), "2026-10-21T12:00:00.000Z");
  });

  /** Quiero ver in order, with its notes. */
  const queue = async (owner: string) => {
    const watchlist = await seed.listOf(owner, WATCHLIST_SLUG);
    const rows = await db.query.listItems.findMany({
      where: eq(listItems.listId, watchlist.id),
      orderBy: [asc(listItems.position)],
      columns: { catalogId: true, queueNote: true, position: true },
    });
    return { id: watchlist.id, rows };
  };

  const queueOfThree = async (name: string) => {
    const owner = await seed.user(name);
    const films = [];
    for (const film of ["Uno", "Dos", "Tres"]) {
      const { catalogId } = await seed.film({ name: `${name} ${film}` });
      const titleId = await seed.title(owner, catalogId);
      await seed.queue(owner, catalogId);
      films.push({ catalogId, titleId });
    }
    const { id } = await queue(owner);
    for (const [position, film] of films.entries()) {
      await db
        .update(listItems)
        .set({ position, queueNote: position === 0 ? "Me la recomendó Ana" : null })
        .where(and(eq(listItems.listId, id), eq(listItems.catalogId, film.catalogId)));
    }
    return { owner, films, listId: id };
  };

  it("«Deshacer» puts the film back in its place, with its note (FIL-138)", async () => {
    const { owner, films } = await queueOfThree("Vera");
    const formData = new FormData();
    formData.set("watchedAt", "2026-10-22");

    await runAsUser(owner, async () => {
      const place = await markTitleWatched(films[0]!.titleId, formData);
      assert.deepEqual(place, { position: 0, queueNote: "Me la recomendó Ana" });
      await undoMarkWatched(films[0]!.titleId, place);
      // «Reintentar» may send it twice.
      await undoMarkWatched(films[0]!.titleId, place);
    });

    const { rows } = await queue(owner);
    assert.deepEqual(
      rows.map((row) => row.catalogId),
      films.map((film) => film.catalogId),
    );
    assert.equal(rows[0]?.queueNote, "Me la recomendó Ana");
    assert.equal((await saved(films[0]!.titleId)).watchedAt, null);
  });

  it("«Deshacer» makes room when the list was reordered meanwhile", async () => {
    const { owner, films, listId } = await queueOfThree("Olga");
    const formData = new FormData();
    formData.set("watchedAt", "2026-10-22");
    await runAsUser(owner, async () => {
      const place = await markTitleWatched(films[0]!.titleId, formData);
      for (const [position, film] of [films[1]!, films[2]!].entries()) {
        await db
          .update(listItems)
          .set({ position })
          .where(and(eq(listItems.listId, listId), eq(listItems.catalogId, film.catalogId)));
      }
      await undoMarkWatched(films[0]!.titleId, place);
    });
    const { rows } = await queue(owner);
    assert.deepEqual(
      rows.map((row) => [row.catalogId, row.position]),
      films.map((film, position) => [film.catalogId, position]),
    );
  });

  it("«Deshacer» without a place, or with a made-up one, adds it at the end", async () => {
    const { owner, films } = await queueOfThree("Inés");
    const formData = new FormData();
    formData.set("watchedAt", "2026-10-22");
    await runAsUser(owner, async () => {
      await markTitleWatched(films[0]!.titleId, formData);
      await undoMarkWatched(films[0]!.titleId, { position: -4, queueNote: "no" });
    });
    const { rows } = await queue(owner);
    assert.deepEqual(
      rows.map((row) => row.catalogId),
      [films[1]!.catalogId, films[2]!.catalogId, films[0]!.catalogId],
    );
    assert.equal(rows.at(-1)?.queueNote, null);
  });
});
