import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, beforeEach, it } from "node:test";
import { asc, eq } from "drizzle-orm";
import {
  moveToListFromWatchlist,
  moveWatchlistItemToTop,
  removeFromWatchlist,
  restoreToWatchlist,
  undoMoveFromWatchlist,
} from "@/app/actions/watchlist";
import { db, listItems } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { ensureWatchlistFor } from "@/lib/title-writes";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("FIL-150 · «Quitar de Quiero ver» and «Mover a una lista» can be undone", () => {
  const seed = seeder("t-fil150");
  let ana = "";
  let otra = "";
  let queueId = "";
  let targetId = "";
  let foreignId = "";
  const films: { titleId: string; catalogId: string; name: string }[] = [];

  const rowsOf = (listId: string) =>
    db.query.listItems.findMany({ where: eq(listItems.listId, listId), orderBy: [asc(listItems.position)] });
  const namesOf = async (listId: string) =>
    (await rowsOf(listId)).map((row) => films.find((film) => film.catalogId === row.catalogId)?.name);

  before(async () => {
    ana = await seed.user("Ana");
    otra = await seed.user("Otra");
    queueId = (await runAsUser(ana, () => ensureWatchlistFor(ana))).id;
    targetId = await seed.collection(ana, "Domingos");
    foreignId = await seed.collection(otra, "Ajena");
    for (const name of ["uno", "dos", "tres", "cuatro"]) {
      const { catalogId } = await seed.film({ name });
      films.push({ name, catalogId, titleId: await seed.title(ana, catalogId) });
    }
  });

  beforeEach(async () => {
    await db.delete(listItems).where(eq(listItems.listId, queueId));
    await db.delete(listItems).where(eq(listItems.listId, targetId));
    for (const [position, film] of films.entries()) {
      await db
        .insert(listItems)
        .values({ listId: queueId, catalogId: film.catalogId, position, addedByUserId: ana, queueNote: `nota ${film.name}` });
    }
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("the title returns to its place with its note and date, and a second tap changes nothing", async () => {
    const start = await rowsOf(queueId);
    const { undo } = await runAsUser(ana, () => removeFromWatchlist(films[1]!.titleId));
    assert.ok(undo);
    assert.deepEqual(await namesOf(queueId), ["uno", "tres", "cuatro"]);
    assert.deepEqual(await runAsUser(ana, () => restoreToWatchlist(undo)), { ok: true });
    assert.deepEqual(await runAsUser(ana, () => restoreToWatchlist(undo)), { ok: true });
    assert.deepEqual(await rowsOf(queueId), start);
  });

  it("makes room when the list was reordered meanwhile", async () => {
    const { undo } = await runAsUser(ana, () => removeFromWatchlist(films[1]!.titleId));
    // «cuatro» to the top rewrites every place: 0 cuatro, 1 uno, 2 tres.
    await runAsUser(ana, () => moveWatchlistItemToTop(films[3]!.titleId));
    await runAsUser(ana, () => restoreToWatchlist(undo!));
    assert.deepEqual(await namesOf(queueId), ["cuatro", "dos", "uno", "tres"]);
    const places = (await rowsOf(queueId)).map((row) => row.position);
    assert.equal(new Set(places).size, places.length, "no two films share a place");
  });

  it("another person cannot use the undo, and a title that is not there gives none", async () => {
    const { undo } = await runAsUser(ana, () => removeFromWatchlist(films[0]!.titleId));
    assert.equal((await runAsUser(otra, () => restoreToWatchlist(undo!))).ok, false);
    assert.deepEqual(await runAsUser(ana, () => removeFromWatchlist(films[0]!.titleId)), { undo: null });
  });

  it("moving takes it out of Quiero ver and into the list; Deshacer reverses both", async () => {
    const start = await rowsOf(queueId);
    const moved = await runAsUser(ana, () => moveToListFromWatchlist(films[2]!.titleId, targetId));
    assert.ok(moved.ok && moved.undo && moved.added);
    assert.equal(moved.listName, "Domingos");
    assert.deepEqual(await namesOf(queueId), ["uno", "dos", "cuatro"]);
    assert.deepEqual(await namesOf(targetId), ["tres"]);
    const undo = moved.undo;
    assert.deepEqual(await runAsUser(ana, () => undoMoveFromWatchlist(undo, films[2]!.titleId, targetId)), { ok: true });
    assert.deepEqual(await rowsOf(queueId), start);
    assert.deepEqual(await namesOf(targetId), []);
  });

  it("a list that already had it keeps it after Deshacer", async () => {
    await seed.addToList(targetId, films[2]!.catalogId, ana);
    const moved = await runAsUser(ana, () => moveToListFromWatchlist(films[2]!.titleId, targetId));
    assert.ok(moved.ok && moved.undo);
    assert.equal(moved.added, false);
    const undo = moved.undo;
    await runAsUser(ana, () => undoMoveFromWatchlist(undo, films[2]!.titleId, null));
    assert.deepEqual(await namesOf(targetId), ["tres"]);
  });

  it("someone else's list is refused and nothing leaves Quiero ver", async () => {
    const moved = await runAsUser(ana, () => moveToListFromWatchlist(films[2]!.titleId, foreignId));
    assert.equal(moved.ok, false);
    assert.equal((await rowsOf(queueId)).length, 4);
  });
});
