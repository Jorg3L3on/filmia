import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, eq } from "drizzle-orm";
import { anotarFilas, decirDeFila, deshacerVista, empezarCon, guardarFilaComoLista, olvidarSenales, responderVista } from "@/app/actions/filas";
import { seenFromParaTi } from "@/app/actions/para-ti";
import { catalog, db, listItems, lists, paraTiFilas, paraTiSenal, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { anotarVistas, loadSenales } from "@/lib/filas/senales";
import { filaAbierta, filtroDe, paginaDeFilas, rehacerFilas } from "@/lib/filas/store";
import type { Fila, FilaVista } from "@/lib/filas/types";
import { DEFAULT_PREFS } from "@/lib/pide/prefs";
import { loadPideSets } from "@/lib/pide/store";
import { titleKeyOf } from "@/lib/pide/engine";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("Para ti: rows over Postgres", () => {
  const seed = seeder("t-filas");
  const GENRES = ["Terror", "Comedia", "Drama", "Acción"];
  let ana = "";
  let bea = "";
  let nuevo = "";
  const films: Array<{ catalogId: string; tmdbId: number }> = [];
  let elsewhere = "";
  const keyOf = (index: number) => titleKeyOf("MOVIE", films[index]!.tmdbId);
  const all = async (userId: string) => {
    const filas: FilaVista[] = [];
    for (;;) {
      const page = await paginaDeFilas(userId, filtroDe(DEFAULT_PREFS, ["NETFLIX"]), filas.map((fila) => fila.key));
      filas.push(...page.filas);
      if (page.fin || page.filas.length === 0) return filas;
    }
  };

  before(async () => {
    ana = await seed.user("Ana", ["NETFLIX"]);
    bea = await seed.user("Bea", ["NETFLIX"]);
    nuevo = await seed.user("Nuevo", ["NETFLIX"]);
    const year = new Date().getUTCFullYear();
    for (let index = 0; index < 90; index++) {
      const film = await seed.film({ name: `filas-${index}`, genres: [GENRES[index % 4]!, GENRES[(index + 1) % 4]!], platforms: ["NETFLIX"], year: index < 14 ? year : 1985 + (index % 38), runtime: 85 + (index % 50) });
      films.push(film);
      await db.update(catalog).set({ imdbRating: 7 + (index % 20) / 10, imdbVotes: 300_000 + index, tmdbPeople: index >= 80 ? [{ id: 77, name: "Lucía Prueba", role: "director", profilePath: "/lucia.jpg" }] : [] }).where(eq(catalog.id, film.catalogId));
    }
    elsewhere = (await seed.film({ name: "filas-otra", genres: ["Terror"], platforms: ["DISNEY"], year })).catalogId;
    for (const [index, rating] of [[80, 10], [81, 9], [82, 9]] as const) await seed.title(ana, films[index]!.catalogId, { watchedAt: new Date(), rating });
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("makes the rows once, stores them, and hands them out without repeating", async () => {
    const filas = await all(ana);
    assert.ok(filas.length >= 6, `${filas.length} rows`);
    assert.equal(new Set(filas.map((fila) => fila.key)).size, filas.length);
    assert.ok(filas.some((fila) => fila.title.startsWith("Lo mejor de")));
    const director = filas.find((fila) => fila.key === "persona:77");
    assert.equal(director?.title, "Te falta de Prueba");
    assert.equal(director?.cara?.profilePath, "/lucia.jpg");
    const covers = filas.flatMap((fila) => fila.titles);
    assert.ok(covers.every((title) => title.platform != null && !title.seen));
    assert.ok(!covers.some((title) => title.id === elsewhere), "only on her platforms");
    assert.equal((await db.select().from(paraTiFilas).where(eq(paraTiFilas.userId, ana))).length, 1);
  });

  it("a watched title leaves the rows at once, without making them again", async () => {
    const before = await db.query.paraTiFilas.findFirst({ where: eq(paraTiFilas.userId, ana) });
    const target = (before!.filas as Fila[]).find((fila) => fila.familia === "ano")!.ids[0]!;
    const film = films.find((item) => item.catalogId === target)!;
    assert.ok((await runAsUser(ana, () => seenFromParaTi(titleKeyOf("MOVIE", film.tmdbId)))).ok);
    const page = await paginaDeFilas(ana, "mine:all", []);
    assert.ok(!page.filas.some((fila) => fila.titles.some((title) => title.id === target)));
  });

  it("«Descansar» takes the row out and «Deshacer» brings it back; «Más» is stored on the theme", async () => {
    const [first] = (await paginaDeFilas(ana, "mine:all", [])).filas;
    assert.deepEqual(await runAsUser(ana, () => decirDeFila(first!.key, "descansa")), { ok: true });
    assert.ok(!(await paginaDeFilas(ana, "mine:all", [])).filas.some((fila) => fila.key === first!.key));
    await runAsUser(ana, () => decirDeFila(first!.key, "descansa", true));
    assert.ok((await paginaDeFilas(ana, "mine:all", [])).filas.some((fila) => fila.key === first!.key));
    await runAsUser(ana, () => decirDeFila("persona:77", "mas"));
    assert.equal((await loadSenales(ana)).find((senal) => senal.key === "p:77")?.gusto, 1);
    assert.equal((await runAsUser(bea, () => decirDeFila("persona:77", "mas"))).ok, false, "not a row of Bea's");
  });

  it("three days untouched and a row rests; one touch starts the count again", async () => {
    const row = (touched: boolean) => [{ key: "genero:27", label: "Terror", touched }];
    const read = async () => (await loadSenales(bea)).find((senal) => senal.key === "genero:27")!;
    await anotarVistas(bea, row(false), "2026-01-01");
    await anotarVistas(bea, row(false), "2026-01-01");
    assert.equal((await read()).pasos, 1, "once a day");
    await anotarVistas(bea, row(true), "2026-01-02");
    assert.equal((await read()).pasos, 0);
    for (const day of ["2026-01-03", "2026-01-04"]) await anotarVistas(bea, row(false), day);
    assert.equal((await read()).restUntil, null);
    await anotarVistas(bea, row(false), "2026-01-05");
    const rested = await read();
    assert.ok(rested.restUntil && rested.restUntil.getTime() > Date.now() + 13 * 86_400_000);
    await runAsUser(ana, () => anotarFilas([{ key: "persona:77", touched: false }, { key: "no-existe", touched: false }]));
    assert.ok(!(await loadSenales(ana)).some((senal) => senal.key === "no-existe"));
  });

  it("«¿Ya la viste?»: the answer is a rating for the taste, and it undoes cleanly", async () => {
    const key = keyOf(40);
    const answered = await runAsUser(ana, () => responderVista(key, "liked"));
    assert.ok(answered.ok && answered.titleId);
    const row = await db.query.titles.findFirst({ where: eq(titles.id, answered.titleId!) });
    assert.ok(row?.watchedAt && row.impliedRating === 8 && row.rating === null);
    assert.ok((await loadSenales(ana)).some((senal) => senal.key === `preg:${key}`));
    assert.deepEqual(await runAsUser(ana, () => deshacerVista(key, answered.titleId, answered.created)), { ok: true });
    assert.equal(await db.query.titles.findFirst({ where: eq(titles.id, answered.titleId!) }), undefined);
    assert.ok(!(await loadSenales(ana)).some((senal) => senal.key === `preg:${key}`));
  });

  it("«Guardar como lista» keeps the row's titles in order, and a second one gets its own name", async () => {
    const saved = await runAsUser(ana, () => guardarFilaComoLista("persona:77"));
    assert.ok(saved.ok);
    const fila = await filaAbierta(ana, "persona:77");
    const items = await db.select({ id: listItems.catalogId }).from(listItems).where(eq(listItems.listId, saved.listId)).orderBy(listItems.position);
    assert.deepEqual(items.map((item) => item.id), fila!.titles.map((title) => title.id));
    const again = await runAsUser(ana, () => guardarFilaComoLista("persona:77"));
    assert.ok(again.ok && again.name !== saved.name);
    assert.equal((await db.select().from(lists).where(and(eq(lists.userId, bea), eq(lists.name, saved.name)))).length, 0);
  });

  it("a new person starts from three films they liked", async () => {
    assert.equal((await runAsUser(nuevo, () => empezarCon([keyOf(1), keyOf(1), keyOf(2)]))).ok, false);
    assert.deepEqual(await runAsUser(nuevo, () => empezarCon([keyOf(1), keyOf(2), keyOf(3)])), { ok: true });
    const own = await db.select().from(titles).where(eq(titles.userId, nuevo));
    assert.ok(own.length === 3 && own.every((row) => row.impliedRating === 8 && row.watchedUndated));
    assert.ok((await all(nuevo)).some((fila) => fila.familia === "porque"));
  });

  it("everything they told Para ti can be erased, and only theirs", async () => {
    await rehacerFilas(bea, "mine:all");
    await runAsUser(ana, () => olvidarSenales());
    assert.equal((await loadSenales(ana)).length, 0);
    assert.ok((await db.select().from(paraTiSenal).where(eq(paraTiSenal.userId, bea))).length > 0);
    assert.ok((await loadPideSets(bea)).platforms.length === 1);
  });
});
