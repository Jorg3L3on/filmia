import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, eq } from "drizzle-orm";
import { addTitleFromTmdb } from "@/app/actions/titles";
import { tonightFromParaTi, undoTonightFromParaTi } from "@/app/actions/para-ti";
import { db, listItems, lists, pickEvents, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { titleKeyOf } from "@/lib/pide/engine";
import { loadPideSets } from "@/lib/pide/store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";
import { removeFromWatchlistFor } from "@/lib/title-writes";

describeWithDb("Para ti: what counts as saved, and «Esta noche» undone (FIL-147)", () => {
  const seed = seeder("t-pide-sets");
  let ana = "";
  let key = "";
  let input = { tmdbId: 0, kind: "MOVIE" as const, name: "", originalName: null, year: 2020, posterPath: null };

  let bea = "";
  let otherKey = "";

  const inQueue = async (userId = ana) =>
    (await db.select({ id: listItems.catalogId }).from(listItems).innerJoin(lists, eq(lists.id, listItems.listId)).where(eq(lists.userId, userId))).length;
  const pins = async (userId = ana) => (await db.select().from(pickEvents).where(and(eq(pickEvents.userId, userId), eq(pickEvents.kind, "pinned")))).length;
  const save = () => runAsUser(ana, () => addTitleFromTmdb({ ...input, destination: "watchlist", addToWatchlist: true }));

  before(async () => {
    ana = await seed.user("Ana", ["NETFLIX"]);
    const film = await seed.film({ name: "pide-sets-film", genres: ["Comedia"], platforms: ["NETFLIX"] });
    key = titleKeyOf("MOVIE", film.tmdbId);
    input = { ...input, tmdbId: film.tmdbId, name: "pide-sets-film" };
    // Her own title: Ana's is still being recomputed after the response.
    bea = await seed.user("Bea", ["NETFLIX"]);
    const second = await seed.film({ name: "pide-sets-other", genres: ["Comedia"], platforms: ["NETFLIX"] });
    otherKey = titleKeyOf("MOVIE", second.tmdbId);
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("a title taken out of Quiero ver is not saved any more and can be saved again", async () => {
    const saved = await save();
    assert.ok(saved.ok);
    assert.ok((await loadPideSets(ana)).saved.has(key));
    await runAsUser(ana, () => removeFromWatchlistFor(ana, saved.titleId));
    const sets = await loadPideSets(ana);
    assert.equal(sets.saved.has(key), false);
    assert.equal(sets.excluded.has(key), false);
    assert.ok(await db.query.titles.findFirst({ where: eq(titles.id, saved.titleId) }), "the title is still the person's");
    assert.ok((await save()).ok);
    assert.ok((await loadPideSets(ana)).saved.has(key));
  });

  it("undoing «Esta noche» keeps a title that was already in Quiero ver", async () => {
    const pinned = await runAsUser(ana, () => tonightFromParaTi(key));
    assert.ok(pinned.ok);
    assert.equal(pinned.queued, false);
    assert.equal(await pins(), 1);
    assert.deepEqual(await runAsUser(ana, () => undoTonightFromParaTi(pinned.titleId, pinned.created, pinned.queued)), { ok: true });
    assert.equal(await pins(), 0);
    assert.equal(await inQueue(), 1);
  });

  it("undoing it on a title that was not there leaves no trace", async () => {
    const pinned = await runAsUser(bea, () => tonightFromParaTi(otherKey));
    assert.ok(pinned.ok && pinned.created && pinned.queued);
    assert.equal(await inQueue(bea), 1);
    assert.deepEqual(await runAsUser(bea, () => undoTonightFromParaTi(pinned.titleId, pinned.created, pinned.queued)), { ok: true });
    assert.equal(await inQueue(bea), 0);
    assert.equal(await pins(bea), 0);
    assert.equal(await db.query.titles.findFirst({ where: eq(titles.userId, bea) }), undefined);
    assert.equal((await runAsUser(bea, () => undoTonightFromParaTi(pinned.titleId, true, true))).ok, false);
  });
});
