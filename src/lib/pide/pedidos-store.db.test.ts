import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, it } from "node:test";
import { eq } from "drizzle-orm";
import { openPedido, removeAllPedidos, removePedido, saveParaTiPrefs } from "@/app/actions/para-ti";
import { catalog, db, paraTiPedido, users } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { NO_DETAILS, titleKeyOf, type PideTitle } from "@/lib/pide/engine";
import { appendHoy, HOY_KEEP, loadHoy, saveHoy } from "@/lib/pide/hoy";
import { PEDIDOS_KEEP } from "@/lib/pide/pedidos";
import { deletePedido, listPedidos, loadPedido, savePedidoAnswer } from "@/lib/pide/pedidos-store";
import { pideFingerprint } from "@/lib/pide/cache";
import { loadPideSets, refreshPideTitles } from "@/lib/pide/store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

const NONE = { excluded: new Set<string>(), saved: new Set<string>() };

const title = (tmdbId: number, change: Partial<PideTitle> = {}): PideTitle => ({
  ...NO_DETAILS,
  key: titleKeyOf("MOVIE", tmdbId),
  tmdbId,
  kind: "MOVIE",
  name: `pedido-${tmdbId}`,
  year: 2021,
  posterPath: null,
  why: "Porque sí",
  where: { tier: "mine", label: "En tu Netflix", platform: "NETFLIX" },
  saved: false,
  rank: 0,
  platforms: ["NETFLIX"],
  ...change,
});

describeWithDb("FIL-128 · «Tus pedidos» and Para ti's switches", () => {
  const seed = seeder("t-pedidos");
  let ana = "";
  let beto = "";
  let film = { catalogId: "", tmdbId: 0 };

  before(async () => {
    ana = await seed.user("Ana", ["NETFLIX"]);
    beto = await seed.user("Beto", ["NETFLIX"]);
    const made = await seed.film({ name: "pedidos-film", genres: ["Suspense", "Crimen", "Drama"], platforms: ["NETFLIX"] });
    film = { catalogId: made.catalogId, tmdbId: made.tmdbId };
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("keeps a conversation with the person's words, refines it and reads it back", async () => {
    const id = randomUUID();
    const first = await savePedidoAnswer(ana, id, "algo de suspenso", [title(11), title(12)]);
    assert.deepEqual([first?.steps, first?.count], [["algo de suspenso"], 2]);
    await savePedidoAnswer(ana, id, "más oscura", [title(13)]);
    await savePedidoAnswer(ana, id, null, [title(14), title(11)]);
    const read = await loadPedido(ana, id, NONE);
    assert.deepEqual(read?.steps, ["algo de suspenso", "más oscura"]);
    assert.deepEqual(read?.titles.map((item) => [item.tmdbId, item.step]), [[13, 1], [14, 1], [11, 0], [12, 0]]);
    // What they watched or dismissed since is gone; what they saved since says so.
    const later = await loadPedido(ana, id, { excluded: new Set(["M12"]), saved: new Set(["M11"]) });
    assert.deepEqual(later?.titles.map((item) => [item.tmdbId, item.saved]), [[13, false], [14, false], [11, true]]);
    const [row] = await listPedidos(ana, { excluded: new Set(["M12"]), saved: new Set(["M11"]) });
    assert.deepEqual([row?.id, row?.count, row?.saved], [id, 3, 1]);
  });

  it("the title they asked to find stays in its conversation after they mark it watched", async () => {
    const id = randomUUID();
    await savePedidoAnswer(ana, id, "la del maestro que mandan al norte", [title(21, { rank: 1 }), title(22, { rank: 0, match: true })]);
    const watched = { excluded: new Set(["M21", "M22"]), saved: new Set<string>() };
    const later = await loadPedido(ana, id, watched);
    assert.deepEqual(later?.titles.map((item) => [item.key, item.match ?? false]), [["M22", true]]);
    const row = (await listPedidos(ana, watched)).find((item) => item.id === id);
    assert.equal(row?.count, 1);
    await deletePedido(ana, id);
  });

  it("a pedido is only its owner's: another person cannot read, extend or delete it", async () => {
    const id = randomUUID();
    await savePedidoAnswer(ana, id, "comedia", [title(21)]);
    assert.equal(await loadPedido(beto, id, NONE), null);
    assert.equal(await savePedidoAnswer(beto, id, "terror", [title(22)]), null);
    assert.equal(await deletePedido(beto, id), false);
    assert.deepEqual(await runAsUser(beto, () => openPedido(id)), { ok: false, error: "Ese pedido ya no está." });
    assert.equal((await runAsUser(beto, () => removePedido(id))).ok, false);
    assert.equal((await runAsUser(ana, () => openPedido("no-es-un-id"))).ok, false);
    const mine = await runAsUser(ana, () => openPedido(id));
    assert.ok(mine.ok && mine.titles.length === 1 && mine.steps[0] === "comedia");
    assert.deepEqual(await runAsUser(ana, () => removePedido(id)), { ok: true });
    assert.equal(await loadPedido(ana, id, NONE), null);
  });

  it("an answer with no titles is not kept", async () => {
    const id = randomUUID();
    assert.equal(await savePedidoAnswer(ana, id, "nada", []), null);
    assert.equal(await loadPedido(ana, id, NONE), null);
  });

  it(`never keeps more than ${PEDIDOS_KEEP} per person, and «Borrar todo» only takes that person's`, async () => {
    const mineOfBeto = randomUUID();
    await savePedidoAnswer(beto, mineOfBeto, "de beto", [title(31)]);
    // Newer than anything the tests above kept for Ana, so those are the ones that go first.
    const start = Date.now() + 1000;
    const ids: string[] = [];
    for (let index = 0; index < PEDIDOS_KEEP + 3; index++) {
      const id = randomUUID();
      ids.push(id);
      await savePedidoAnswer(ana, id, `pedido ${index}`, [title(100 + index)], new Date(start + index * 1000));
    }
    const kept = await db.select({ id: paraTiPedido.id }).from(paraTiPedido).where(eq(paraTiPedido.userId, ana));
    assert.equal(kept.length, PEDIDOS_KEEP);
    // The newest thirty stay: every older one went.
    assert.deepEqual(new Set(kept.map((row) => row.id)), new Set(ids.slice(-PEDIDOS_KEEP)));
    const listed = await listPedidos(ana, NONE);
    assert.equal(listed[0]?.id, ids[ids.length - 1]);
    assert.deepEqual(await runAsUser(ana, () => removeAllPedidos()), { ok: true });
    assert.equal((await listPedidos(ana, NONE)).length, 0);
    assert.equal((await listPedidos(beto, NONE)).length, 1);
  });

  it("remembers the switches, and never stores both kinds off", async () => {
    assert.deepEqual((await loadPideSets(ana)).prefs, { mine: true, movies: true, series: true });
    await runAsUser(ana, () => saveParaTiPrefs({ mine: false, movies: false, series: true }));
    assert.deepEqual((await loadPideSets(ana)).prefs, { mine: false, movies: false, series: true });
    await runAsUser(ana, () => saveParaTiPrefs({ mine: true, movies: false, series: false }));
    const stored = await db.query.users.findFirst({ where: eq(users.id, ana), columns: { paraTiPrefs: true } });
    assert.deepEqual(stored?.paraTiPrefs, { mine: true, movies: true, series: true });
    assert.deepEqual((await loadPideSets(beto)).prefs, { mine: true, movies: true, series: true });
  });

  it("«Otra tanda» adds to today's deck; a stored title gets what the catalog knows", async () => {
    const now = new Date("2026-12-25T18:00:00Z");
    await saveHoy(ana, [title(41), title(42)], now);
    await appendHoy(ana, [title(42), title(film.tmdbId, { name: "pedidos-film" })], now);
    const today = await loadHoy(ana, new Set(), now);
    assert.deepEqual(today?.map((item) => item.tmdbId), [41, 42, film.tmdbId]);
    assert.ok(HOY_KEEP >= 3);
    // The next day starts over.
    assert.equal(await loadHoy(ana, new Set(), new Date("2026-12-26T18:00:00Z")), null);
    await db.update(catalog).set({ imdbRating: 8.1, rtScore: 90, metascore: 77, runtimeMinutes: 121, posterAmbient: "10 20 30" }).where(eq(catalog.id, film.catalogId));
    const fresh = await refreshPideTitles(today ?? [], new Set([titleKeyOf("MOVIE", film.tmdbId)]));
    const last = fresh[fresh.length - 1];
    assert.deepEqual([last?.imdbRating, last?.rtScore, last?.metascore, last?.runtimeMinutes, last?.posterAmbient, last?.genre, last?.saved], [8.1, 90, 77, 121, "10 20 30", "Suspense · Crimen", true]);
    // One the catalog does not know keeps what it had.
    assert.deepEqual([fresh[0]?.imdbRating, fresh[0]?.saved], [null, false]);
  });

  it("«Mis plataformas» is a different question for the cache", () => {
    const request = { text: "algo", kind: "all", history: [], shown: [] };
    assert.equal(pideFingerprint(request, "v1"), pideFingerprint({ ...request, scope: "all" }, "v1"));
    assert.notEqual(pideFingerprint(request, "v1"), pideFingerprint({ ...request, scope: "mine" }, "v1"));
  });
});
