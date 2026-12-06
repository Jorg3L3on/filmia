import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq } from "drizzle-orm";
import { dismissFromParaTi, seenFromParaTi, undoDismissFromParaTi, undoSeenFromParaTi } from "@/app/actions/para-ti";
import { db, pickEvents, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { titleKeyOf } from "@/lib/pide/engine";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("Para ti decision actions (FIL-I65-5)", () => {
  const seed = seeder("t-para-ti-act");
  let ana = "";
  let film = { catalogId: "", tmdbId: 0, kind: "MOVIE" as const };

  before(async () => {
    ana = await seed.user("Ana", ["NETFLIX"]);
    const made = await seed.film({ name: "para-ti-film", genres: ["Comedia"], platforms: ["NETFLIX"] });
    film = { catalogId: made.catalogId, tmdbId: made.tmdbId, kind: "MOVIE" };
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("«Ya la vi» and «No me interesa» write and undo by title key", async () => {
    const key = titleKeyOf(film.kind, film.tmdbId);
    const seen = await runAsUser(ana, () => seenFromParaTi(key));
    assert.ok(seen.ok);
    const row = await db.query.titles.findFirst({ where: eq(titles.id, seen.titleId) });
    assert.ok(row?.watchedAt && row.watchedUndated);
    assert.deepEqual(await runAsUser(ana, () => undoSeenFromParaTi(seen.titleId, seen.created)), { ok: true });
    assert.equal(await db.query.titles.findFirst({ where: eq(titles.id, seen.titleId) }), undefined);

    assert.deepEqual(await runAsUser(ana, () => dismissFromParaTi(key)), { ok: true });
    const dismissed = await db.select().from(pickEvents).where(eq(pickEvents.userId, ana));
    assert.ok(dismissed.some((event) => event.kind === "less_like" && event.catalogId === film.catalogId));
    assert.deepEqual(await runAsUser(ana, () => undoDismissFromParaTi(key)), { ok: true });
    assert.equal((await runAsUser(ana, () => dismissFromParaTi("X99"))).ok, false);
  });
});
