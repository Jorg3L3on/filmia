import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq, sql } from "drizzle-orm";
import { dismissFromSesion, recordSesionEvents, seenFromSesion, undoDismissFromSesion, undoSeenFromSesion } from "@/app/actions/sesion";
import { db, pickEvents, sessionEvents, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { titleKey } from "@/lib/sesion/payload";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("Para ti session actions (FIL-I65-5)", () => {
  const seed = seeder("t-sesion-act");
  let ana = "";
  let film = { catalogId: "", tmdbId: 0, kind: "MOVIE" as const };

  before(async () => {
    ana = await seed.user("Ana", ["NETFLIX"]);
    const made = await seed.film({ name: "sesion-film", genres: ["Comedia"], platforms: ["NETFLIX"] });
    film = { catalogId: made.catalogId, tmdbId: made.tmdbId, kind: "MOVIE" };
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("writes a session's events and never stores text the person typed", async () => {
    const typed = "algo como Superbad pero británico";
    const key = titleKey(film.kind, film.tmdbId);
    const result = await runAsUser(ana, () =>
      recordSesionEvents("abc123def456", [
        { kind: "bet_shown", key, position: 1 },
        { kind: "answer", dial: "risa", side: "high" },
        { kind: "skip", dial: "miedo" },
        { kind: "undo", dial: "risa" },
        { kind: "typed", text: typed, query: typed },
        { kind: "reaction", key, side: "more", position: 3, note: typed },
        { kind: "chosen", key, position: 1 },
        { kind: "opened_platform", key, position: 1 },
        { kind: "sql injection'); drop table", dial: typed, side: typed },
      ]),
    );
    assert.deepEqual(result, { ok: true });
    const rows = await db.select().from(sessionEvents).where(eq(sessionEvents.userId, ana));
    assert.deepEqual(
      rows.map((row) => row.kind).sort(),
      ["answer", "bet_shown", "chosen", "opened_platform", "reaction", "skip", "typed", "undo"],
    );
    assert.ok(rows.every((row) => row.sessionId === "abc123def456"));
    assert.equal(rows.find((row) => row.kind === "bet_shown")!.catalogId, film.catalogId);
    assert.equal(rows.find((row) => row.kind === "answer")!.side, "high");
    // No column of any row holds the typed words; the table has no free-text column at all.
    assert.ok(!JSON.stringify(rows).includes("Superbad"));
    const columns = await db.execute(sql`select column_name, data_type from information_schema.columns where table_name = 'SessionEvent'`);
    const names = (columns.rows as Array<{ column_name: string }>).map((row) => row.column_name).sort();
    assert.deepEqual(names, ["catalogId", "createdAt", "dial", "id", "kind", "position", "sessionId", "side", "userId"]);
  });

  it("refuses a bad session id and an anonymous caller", async () => {
    assert.equal((await runAsUser(ana, () => recordSesionEvents("../x", [{ kind: "answer", dial: "risa", side: "high" }]))).ok, false);
    await assert.rejects(runAsUser(null, () => recordSesionEvents("abc123def456", [])));
  });

  it("«Ya la vi» and «No me interesa» write and undo by title key", async () => {
    const key = titleKey(film.kind, film.tmdbId);
    const seen = await runAsUser(ana, () => seenFromSesion(key));
    assert.ok(seen.ok);
    const row = await db.query.titles.findFirst({ where: eq(titles.id, seen.titleId) });
    assert.ok(row?.watchedAt && row.watchedUndated);
    assert.deepEqual(await runAsUser(ana, () => undoSeenFromSesion(seen.titleId, seen.created)), { ok: true });
    assert.equal(await db.query.titles.findFirst({ where: eq(titles.id, seen.titleId) }), undefined);

    assert.deepEqual(await runAsUser(ana, () => dismissFromSesion(key)), { ok: true });
    const dismissed = await db.select().from(pickEvents).where(eq(pickEvents.userId, ana));
    assert.ok(dismissed.some((event) => event.kind === "less_like" && event.catalogId === film.catalogId));
    assert.deepEqual(await runAsUser(ana, () => undoDismissFromSesion(key)), { ok: true });
    assert.equal((await runAsUser(ana, () => dismissFromSesion("X99"))).ok, false);
  });
});
