import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, eq } from "drizzle-orm";
import { markTmdbTitleWatched } from "@/app/actions/title-preview";
import { addTitleFromTmdb, setTitleRating } from "@/app/actions/titles";
import { markTitleWatched } from "@/app/actions/watchlist";
import { catalog, db, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { FUTURE_DATE_ERROR } from "@/lib/diary-date";
import { ownTitleIds } from "@/lib/ficha-vista-sigue-store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

describeWithDb("FIL-145 · the server never writes a viewing that has not happened", () => {
  const seed = seeder("t-fil145");
  let owner = "";
  let titleId = "";
  let catalogId = "";
  let tmdbId = 0;

  before(async () => {
    owner = await seed.user("Dueña");
    const film = await seed.film({ name: "fecha-futura" });
    catalogId = film.catalogId;
    titleId = await seed.title(owner, catalogId);
    const row = await db.query.catalog.findFirst({ where: eq(catalog.id, catalogId), columns: { tmdbId: true } });
    tmdbId = row!.tmdbId!;
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  const read = () => db.query.titles.findFirst({ where: eq(titles.id, titleId) });

  it("«Vi esto» on a title you have", async () => {
    await assert.rejects(
      runAsUser(owner, () => markTitleWatched(titleId, form({ watchedAt: "2999-01-15" }))),
      new RegExp(FUTURE_DATE_ERROR),
    );
    assert.equal((await read())?.watchedAt, null);
    await runAsUser(owner, () => markTitleWatched(titleId, form({ watchedAt: "2024-01-15" })));
    assert.equal((await read())?.watchedAt?.toISOString().slice(0, 10), "2024-01-15");
  });

  it("a preview refuses it before creating the Title", async () => {
    const other = await seed.user("Otra");
    const snapshot = { tmdbId, kind: "MOVIE" as const, name: "fecha-futura" };
    const viaPreview = await runAsUser(other, () => markTmdbTitleWatched(snapshot, form({ watchedAt: "2999-01-15" })));
    const viaAdd = await runAsUser(other, () =>
      addTitleFromTmdb({ ...snapshot, destination: "watched", watchedAt: "2999-01-15" }),
    );
    assert.deepEqual([viaPreview, viaAdd], [
      { ok: false, error: FUTURE_DATE_ERROR },
      { ok: false, error: FUTURE_DATE_ERROR },
    ]);
    const made = await db.select().from(titles).where(and(eq(titles.userId, other), eq(titles.catalogId, catalogId)));
    assert.equal(made.length, 0);
  });

  it("rating from «Tu función» keeps the review and the date", async () => {
    await runAsUser(owner, () => markTitleWatched(titleId, form({ watchedAt: "2024-01-15", review: "Mi reseña" })));
    await runAsUser(owner, () => setTitleRating(titleId, form({ rating: "8" })));
    const row = await read();
    assert.deepEqual([row?.rating, row?.review, row?.watchedAt?.toISOString().slice(0, 10)], [8, "Mi reseña", "2024-01-15"]);
  });

  it("finds your own Titles of the films the page already shows", async () => {
    assert.deepEqual([...(await ownTitleIds(owner, [tmdbId, 999_999_999]))], [titleId]);
    assert.equal((await ownTitleIds(owner, [])).size, 0);
  });
});
