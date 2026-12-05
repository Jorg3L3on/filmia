import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq } from "drizzle-orm";
import { answerNever, correctGusto } from "@/app/actions/gusto";
import { catalog, db, tonightRecos, userTaste } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { forgetUserAffinity } from "@/lib/affinity-store";
import { loadUserTaste } from "@/lib/gusto/store";
import { loadGustoView } from "@/lib/gusto/view";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";
import { loadRecoEntries } from "@/lib/tonight-store";

describeWithDb("«Nunca me muestres» in Hoy (FIL-I64-2)", () => {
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
    // Hoy's recommended pool for Ana and Beto: every film.
    await db.insert(tonightRecos).values(
      [ana, beto].flatMap((userId) => Object.values(films).map(({ catalogId }, rank) => ({ userId, catalogId, rank, score: 1, sourceKind: "discover" }))),
    );
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  /** The catalog ids on Hoy's recommended cards. Para ti (FIL-I66) hands the list to Claude instead. */
  const offered = async (userId: string) => {
    forgetUserAffinity(userId);
    return new Set((await loadRecoEntries(userId, ["NETFLIX"], [], new Date())).map((entry) => entry.card.id));
  };

  it("a confirmed entry hides its titles from Hoy's recommended cards", async () => {
    for (const [type, value] of [
      ["kind", "SERIES"],
      ["animation-family", "1"],
      ["lang", "ko"],
    ] as const) {
      assert.deepEqual(await runAsUser(ana, () => answerNever(type, value, "confirm")), { ok: true });
    }
    const shown = await offered(ana);
    for (const name of hidden) assert.equal(shown.has(films[name]!.catalogId), false, `Hoy: ${name}`);
    assert.ok(shown.has(films["libre-1"]!.catalogId), "Hoy keeps the rest");

    // Beto's list is his own.
    const betos = await offered(beto);
    assert.ok(betos.has(films.serie!.catalogId) && betos.has(films.coreana!.catalogId));
  });

  it("«Quitar» brings the titles back and leaves the entry rejected, so it is never proposed again", async () => {
    assert.deepEqual(await runAsUser(ana, () => answerNever("lang", "ko", "remove")), { ok: true });
    assert.ok((await offered(ana)).has(films.coreana!.catalogId));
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
