import "@/lib/test-support/node-async-local-storage";

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, eq } from "drizzle-orm";
import { catalog, db, juegoPartidas, juegoRondas } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { DIARIA_MIN_VOTES } from "@/lib/juegos/diarias/core";
import { loadDetallePool, openDetalle, peekDetalle, readFirstCropSource } from "@/lib/juegos/diarias/detalle-store";
import { loadLineaPool, openLinea, peekLinea } from "@/lib/juegos/diarias/linea-store";
import { loadRepartoPool, openReparto, peekReparto } from "@/lib/juegos/diarias/reparto-store";
import { peekCuadricula } from "@/lib/juegos/diarias/cuadricula-store";
import { loadMayorPool, openDailyMayor, peekDailyMayor } from "@/lib/juegos/mayor/store";
import { jugarDesdePortada } from "@/lib/juegos/portada-jugada";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

/** FIL-104 · The first move of a daily made on the portada, over thirty fictitious films. */
describeWithDb("a daily played from the portada (FIL-104)", () => {
  const seed = seeder("t-portada");
  const day = "2031-06-18";
  const now = new Date(`${day}T18:00:00Z`);
  const ids = new Set<string>();
  const only = <T extends { id: string }>(pool: T[]) => pool.filter((film) => ids.has(film.id));
  let eva = "";
  let ana = "";

  const cleanRounds = () => db.delete(juegoRondas).where(eq(juegoRondas.day, day));
  const partidasOf = (userId: string) => db.query.juegoPartidas.findMany({ where: and(eq(juegoPartidas.userId, userId), eq(juegoPartidas.day, day)) });
  const jugar = (id: string, step: number, jugada: unknown, on = day) => jugarDesdePortada(ana, { id, day: on, step, jugada }, now);

  before(async () => {
    await cleanRounds();
    eva = await seed.user("Eva");
    ana = await seed.user("Ana");
    for (let index = 0; index < 30; index += 1) {
      const film = await seed.film({ name: `Portada de prueba ${index}`, year: 1935 + index * 3 });
      const tmdbPeople = Array.from({ length: 8 }, (_, order) => ({ id: 81_000 + index * 10 + order, name: `Actor ${index}-${order}`, role: "cast", order, character: `Papel ${order}` }));
      await db
        .update(catalog)
        .set({ imdbVotes: 900_000, imdbRating: 4 + index * 0.17, rtScore: 20 + index * 2, runtimeMinutes: 80 + index * 4, posterPath: `/portada-${index}.jpg`, tmdbPeople })
        .where(eq(catalog.id, film.catalogId));
      ids.add(film.catalogId);
    }
    assert.ok(900_000 > DIARIA_MIN_VOTES);
    // Eva opens each daily first, so its round is made only of this suite's films.
    await openDailyMayor(eva, now, { pool: async (lens) => only(await loadMayorPool(lens)) });
    await openLinea(eva, now, { pool: async () => only(await loadLineaPool()) });
    await openDetalle(eva, now, { pool: async () => only(await loadDetallePool()) });
    await openReparto(eva, now, { pool: async () => only(await loadRepartoPool()) });
  });

  after(async () => {
    await cleanRounds();
    await seed.cleanup();
    await closeLocalPg();
  });

  it("looking shows each first step and stores nothing, nor what is hidden", async () => {
    const [mayor, linea, detalle, reparto, cuadricula] = await Promise.all([
      peekDailyMayor(ana, now),
      peekLinea(ana, now),
      peekDetalle(ana, now),
      peekReparto(ana, now),
      peekCuadricula(ana, now),
    ]);
    assert.ok(mayor?.step && linea?.card && detalle && reparto?.cast.length);
    assert.equal(cuadricula, null, "nobody opened the grid: it is not built from a look");
    for (const view of [mayor, linea, detalle, reparto]) assert.equal(view.partidaId, "");
    assert.deepEqual(Object.keys(mayor.step.right).sort(), ["catalogId", "name", "posterPath"]);
    assert.ok(!("year" in linea.card));
    for (const view of [detalle, reparto]) assert.doesNotMatch(JSON.stringify(view), /Portada de prueba|\/portada-/);
    assert.deepEqual(await partidasOf(ana), []);
  });

  it("the first crop is served only for today", async () => {
    assert.equal((await readFirstCropSource(ana, day, now))?.level, 1);
    assert.equal(await readFirstCropSource(ana, "2031-06-17", now), null);
    assert.deepEqual(await partidasOf(ana), []);
  });

  it("a malformed move, another day's card or an unknown game never starts a daily", async () => {
    assert.equal((await jugar("mayor", 0, "arriba")).ok, false);
    assert.equal((await jugar("linea", 0, "0")).ok, false);
    assert.equal((await jugar("linea", -1, 0)).ok, false);
    assert.equal((await jugar("detalle", 0, { name: "" })).ok, false);
    assert.equal((await jugar("cuadricula", 0, 1)).ok, false);
    assert.equal((await jugar("mayor", 0, "mayor", "2031-06-17")).ok, false);
    assert.deepEqual(await partidasOf(ana), []);
  });

  it("the first answer of Mayor o menor counts, once, and the game goes on at the second", async () => {
    const res = await jugar("mayor", 0, "mayor");
    assert.ok(res.ok);
    assert.equal(res.sigue, "Seguir, van 1 de 10");
    assert.match(res.dice, res.correct ? /^¡Bien!/ : /^No era/);
    assert.ok(res.valor);
    const opened = await openDailyMayor(ana, now);
    assert.ok(opened.status === "ok");
    assert.equal(opened.view.step?.index, 1);
    assert.deepEqual(opened.view.answers, [res.correct]);
    assert.deepEqual(await jugar("mayor", 0, "menor"), { ok: false, error: "Esa ya la contestaste." });
    assert.equal((await partidasOf(ana)).length, 1);
  });

  it("Línea, Detalle and Reparto keep the first move too", async () => {
    const linea = await jugar("linea", 0, 0);
    assert.ok(linea.ok);
    assert.equal(linea.sigue, "Seguir, van 1 de 8");
    assert.match(linea.valor ?? "", /^\d{4}$/);
    const guess = { tmdbId: 1, name: "Otra película" };
    const detalle = await jugar("detalle", 0, guess);
    assert.ok(detalle.ok && !detalle.correct);
    assert.equal(detalle.posterPath, null);
    assert.equal(detalle.sigue, "Seguir, paso 2 de 6");
    const reparto = await jugar("reparto", 0, guess);
    assert.ok(reparto.ok && !reparto.correct);
    assert.match(reparto.sigue, /^Seguir, van 1 de /);
    assert.equal((await peekLinea(ana, now))?.step, 1);
    assert.equal((await partidasOf(ana)).length, 4);
  });
});
