import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { answerNever, correctGusto } from "@/app/actions/gusto";
import { catalog, db, paraTiPool, tonightRecos, userTaste } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { forgetUserAffinity } from "@/lib/affinity-store";
import { loadUserTaste } from "@/lib/gusto/store";
import { loadGustoView } from "@/lib/gusto/view";
import { DEFAULT_FILTERS } from "@/lib/para-ti/rank";
import { forgetParaTiCaches, loadAntojoTitles, loadParaTiShelves } from "@/lib/para-ti/store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";
import { loadRecoEntries } from "@/lib/tonight-store";

describeWithDb("«Nunca me muestres» across Para ti and Hoy (FIL-I64-2)", () => {
  const seed = seeder("t-gusto");
  let ana = "";
  let beto = "";
  const films: Record<string, { catalogId: string; kind: "MOVIE" | "SERIES" }> = {};
  const hidden = ["serie", "animada", "coreana"] as const;

  before(async () => {
    ana = await seed.user("Ana", ["NETFLIX"]);
    beto = await seed.user("Beto", ["NETFLIX"]);
    films.serie = await seed.film({ name: "serie", kind: "SERIES", genres: ["Comedia"], platforms: ["NETFLIX"] });
    films.animada = await seed.film({ name: "animada", genres: ["Animación", "Comedia", "Familia"], platforms: ["NETFLIX"] });
    films.coreana = await seed.film({ name: "coreana", genres: ["Comedia"], platforms: ["NETFLIX"] });
    await db.update(catalog).set({ originalLanguage: "ko" }).where(eq(catalog.id, films.coreana.catalogId));
    for (const name of ["libre-1", "libre-2", "libre-3", "libre-4", "libre-5"]) {
      films[name] = await seed.film({ name, genres: ["Comedia"], platforms: ["NETFLIX"] });
      await db.update(catalog).set({ originalLanguage: "en" }).where(eq(catalog.id, films[name]!.catalogId));
    }
    const rows = Object.values(films).flatMap(({ catalogId, kind }, rank) =>
      ["reir", "joya"].map((antojo) => ({ antojo, kind, catalogId, rank, voteAverage: 7.5, voteCount: 900 })),
    );
    await db.insert(paraTiPool).values(rows);
    // Hoy's recommended pool for Ana: every film.
    await db.insert(tonightRecos).values(
      Object.values(films).map(({ catalogId }, rank) => ({ userId: ana, catalogId, rank, score: 1, sourceKind: "discover" })),
    );
    forgetParaTiCaches();
  });

  after(async () => {
    await db.delete(paraTiPool).where(inArray(paraTiPool.catalogId, Object.values(films).map((film) => film.catalogId)));
    await seed.cleanup();
    await closeLocalPg();
  });

  const ids = (list: ReadonlyArray<{ catalogId: string }>) => new Set(list.map((item) => item.catalogId));

  it("a confirmed entry hides its titles from every antojo, the opening shelves and Hoy's recommended cards", async () => {
    for (const [type, value] of [
      ["kind", "SERIES"],
      ["animation-family", "1"],
      ["lang", "ko"],
    ] as const) {
      assert.deepEqual(await runAsUser(ana, () => answerNever(type, value, "confirm")), { ok: true });
    }
    forgetUserAffinity(ana);
    for (const antojo of ["reir", "joya"] as const) {
      const reading = await loadAntojoTitles(ana, antojo, DEFAULT_FILTERS);
      const shown = ids(reading.titles);
      for (const name of hidden) assert.equal(shown.has(films[name]!.catalogId), false, `${antojo}: ${name}`);
      assert.ok(shown.has(films["libre-1"]!.catalogId), `${antojo}: the rest stays`);
    }
    const { shelves } = await loadParaTiShelves(ana, DEFAULT_FILTERS);
    assert.ok(shelves.length > 0, "the opening has shelves");
    for (const shelf of shelves) {
      const shown = ids(shelf.titles);
      for (const name of hidden) assert.equal(shown.has(films[name]!.catalogId), false, `${shelf.id}: ${name}`);
    }
    const recos = await loadRecoEntries(ana, ["NETFLIX"], [], new Date());
    const recoIds = new Set(recos.map((entry) => entry.card.id));
    for (const name of hidden) assert.equal(recoIds.has(films[name]!.catalogId), false, `Hoy: ${name}`);
    assert.ok(recoIds.has(films["libre-1"]!.catalogId), "Hoy keeps the rest");

    // Beto's Para ti is his own.
    const betos = ids((await loadAntojoTitles(beto, "reir", DEFAULT_FILTERS)).titles);
    assert.ok(betos.has(films.serie!.catalogId) && betos.has(films.coreana!.catalogId));
  });

  it("«Quitar» brings the titles back and leaves the entry rejected, so it is never proposed again", async () => {
    assert.deepEqual(await runAsUser(ana, () => answerNever("lang", "ko", "remove")), { ok: true });
    const shown = ids((await loadAntojoTitles(ana, "reir", DEFAULT_FILTERS)).titles);
    assert.ok(shown.has(films.coreana!.catalogId));
    const stored = await loadUserTaste(ana);
    assert.equal(stored.neverList.find((entry) => entry.type === "lang")?.state, "rejected");
    const view = await loadGustoView(ana);
    assert.equal(view.nunca.some((line) => line.key === "lang:ko"), false);
  });

  it("«No es cierto» is stored per person and the line never comes back; bad input and strangers are refused", async () => {
    assert.deepEqual(await runAsUser(ana, () => correctGusto("tuyo", "dir:525")), { ok: true });
    assert.deepEqual(await runAsUser(ana, () => correctGusto("tuyo", "dir:525")), { ok: true });
    const row = await db.query.userTaste.findFirst({ where: eq(userTaste.userId, ana) });
    assert.equal((row?.corrections as unknown[]).length, 1, "the same correction is kept once");
    assert.equal((await runAsUser(ana, () => correctGusto("otra", "x"))).ok, false);
    assert.equal((await runAsUser(ana, () => answerNever("lang", "korean", "confirm"))).ok, false);
    await assert.rejects(runAsUser(null, () => answerNever("kind", "SERIES", "confirm")));
    assert.equal((await loadUserTaste(beto)).neverList.length, 0);
  });
});
