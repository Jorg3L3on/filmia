import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, asc, eq } from "drizzle-orm";
import { deshacerLaVi, laViEnTop } from "@/app/actions/cine";
import { addToWatchlistById } from "@/app/actions/watchlist";
import { db, listItems, lists, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { getUserYearTop } from "@/lib/cine-top-store";
import { WATCHLIST_SLUG } from "@/lib/list-slugs";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("FIL-158 · una película guardada que entra al top del año", () => {
  const seed = seeder("t-fil-158");
  const year = 2024;
  let owner = "";
  const films: Array<{ titleId: string; catalogId: string; tmdbId: number; name: string }> = [];

  const enCola = async () =>
    (
      await db
        .select({ catalogId: listItems.catalogId })
        .from(listItems)
        .innerJoin(lists, eq(lists.id, listItems.listId))
        .where(and(eq(lists.userId, owner), eq(lists.slug, WATCHLIST_SLUG)))
        .orderBy(asc(listItems.position))
    ).map((row) => row.catalogId);

  before(async () => {
    owner = await seed.user("Cinéfila");
    for (const name of ["uno", "dos", "tres"]) {
      const film = await seed.film({ name, year });
      const row = await db.query.catalog.findFirst({ where: (table, { eq: is }) => is(table.id, film.catalogId), columns: { tmdbId: true, name: true } });
      const titleId = await seed.title(owner, film.catalogId);
      films.push({ titleId, catalogId: film.catalogId, tmdbId: row!.tmdbId, name: row!.name });
      await runAsUser(owner, () => addToWatchlistById(titleId));
    }
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("leaves Quiero ver when it is marked as seen, and «Deshacer» puts it back in its place", async () => {
    const antes = await enCola();
    assert.equal(antes.length, 3);
    const film = films.find((item) => item.catalogId === antes[1])!;
    const vista = await runAsUser(owner, () => laViEnTop(year, { tmdbId: film.tmdbId, name: film.name, originalName: null, year, posterPath: null }, []));
    assert.ok(vista.ok, JSON.stringify(vista));
    assert.equal(vista.titleId, film.titleId);
    assert.deepEqual(await enCola(), [antes[0], antes[2]]);
    assert.deepEqual((await getUserYearTop(owner, year))?.titleIds, [film.titleId]);

    const vuelta = await runAsUser(owner, () => deshacerLaVi(year, vista.titleId, vista.created, [], vista.cola));
    assert.deepEqual(vuelta, { ok: true });
    assert.deepEqual(await enCola(), antes);
    const own = await db.query.titles.findFirst({ where: eq(titles.id, film.titleId), columns: { watchedAt: true } });
    assert.equal(own?.watchedAt, null);
  });

  it("someone else's undo puts nothing in your Quiero ver", async () => {
    const antes = await enCola();
    const other = await seed.user("Otra");
    const film = films[0]!;
    const vista = await runAsUser(owner, () => laViEnTop(year, { tmdbId: film.tmdbId, name: film.name, originalName: null, year, posterPath: null }, []));
    assert.ok(vista.ok);
    await runAsUser(other, () => deshacerLaVi(year, vista.titleId, false, [], vista.cola));
    assert.equal((await enCola()).length, antes.length - 1);
  });
});
