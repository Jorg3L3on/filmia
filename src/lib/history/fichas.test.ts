import { describeWithDb } from "@/lib/test-support/local-db";

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { db, openedFichas, users } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import {
  HISTORY_KEEP,
  clearFichas,
  getRecentFichas,
  parseOpenedFicha,
  parseRecentFicha,
  recordFicha,
  removeFicha,
  restoreFichas,
} from "@/lib/history/fichas";
import { HISTORY_ROW_SIZE, type RecentFicha } from "@/lib/history/types";

const dune: RecentFicha = { kind: "MOVIE", tmdbId: 693134, name: "Duna: Parte dos", posterPath: "/dune.jpg", year: 2024, openedAt: "2026-12-01T10:00:00.000Z" };

describe("opened fichas input (FIL-I81-2)", () => {
  it("accepts a ficha and trims its name", () => {
    assert.deepEqual(parseOpenedFicha({ kind: "MOVIE", tmdbId: 693134, name: "  Duna  ", posterPath: "/dune.jpg", year: 2024 }), {
      kind: "MOVIE", tmdbId: 693134, name: "Duna", posterPath: "/dune.jpg", year: 2024,
    });
  });

  it("refuses what is not a ficha", () => {
    assert.equal(parseOpenedFicha(null), null);
    assert.equal(parseOpenedFicha({ kind: "PERSON", tmdbId: 1, name: "x" }), null);
    assert.equal(parseOpenedFicha({ kind: "MOVIE", tmdbId: -1, name: "x" }), null);
    assert.equal(parseOpenedFicha({ kind: "MOVIE", tmdbId: 1.5, name: "x" }), null);
    assert.equal(parseOpenedFicha({ kind: "MOVIE", tmdbId: 1, name: "   " }), null);
  });

  it("drops a poster that is not a TMDB path and a year that is not one", () => {
    const ficha = parseOpenedFicha({ kind: "SERIES", tmdbId: 1, name: "x", posterPath: "https://evil.test/p.jpg", year: "2024" });
    assert.equal(ficha?.posterPath, null);
    assert.equal(ficha?.year, null);
  });

  it("needs a real moment to put a ficha back", () => {
    assert.equal(parseRecentFicha({ ...dune, openedAt: "ayer" }), null);
    assert.deepEqual(parseRecentFicha(dune), dune);
  });
});

describeWithDb("opened fichas in the database (FIL-I81-2)", () => {
  const userId = "user-fil-i81-2-history";
  const at = (minutes: number) => new Date(Date.UTC(2026, 11, 1, 12, minutes));

  before(async () => {
    await db.delete(users).where(eq(users.id, userId));
    await db.insert(users).values({ id: userId, email: "fil-i81-2@filmia.test", name: "Historial" });
  });

  after(async () => {
    await db.delete(users).where(eq(users.id, userId));
    await closeLocalPg();
  });

  it("notes any ficha, newest first, and moves one opened again to the front", async () => {
    await db.delete(openedFichas).where(eq(openedFichas.userId, userId));
    await recordFicha(userId, { kind: "MOVIE", tmdbId: 1, name: "Uno", posterPath: null, year: 2001 }, at(1));
    await recordFicha(userId, { kind: "SERIES", tmdbId: 2, name: "Dos", posterPath: null, year: null }, at(2));
    await recordFicha(userId, { kind: "MOVIE", tmdbId: 1, name: "Uno (nuevo nombre)", posterPath: "/1.jpg", year: 2001 }, at(3));
    const fichas = await getRecentFichas(userId);
    assert.deepEqual(fichas.map((ficha) => [ficha.tmdbId, ficha.name]), [[1, "Uno (nuevo nombre)"], [2, "Dos"]]);
    assert.equal(fichas[0].openedAt, at(3).toISOString());
  });

  it("shows the newest 15 and keeps only the newest HISTORY_KEEP", async () => {
    await db.delete(openedFichas).where(eq(openedFichas.userId, userId));
    for (let n = 1; n <= HISTORY_KEEP + 5; n += 1) {
      await recordFicha(userId, { kind: "MOVIE", tmdbId: 100 + n, name: `Ficha ${n}`, posterPath: null, year: null }, at(n));
    }
    const fichas = await getRecentFichas(userId);
    assert.equal(fichas.length, HISTORY_ROW_SIZE);
    assert.equal(fichas[0].tmdbId, 100 + HISTORY_KEEP + 5);
    const kept = await db.select().from(openedFichas).where(eq(openedFichas.userId, userId));
    assert.equal(kept.length, HISTORY_KEEP);
  });

  it("the ✕ forgets one and «Deshacer» puts it back in its place", async () => {
    await db.delete(openedFichas).where(eq(openedFichas.userId, userId));
    await recordFicha(userId, { kind: "MOVIE", tmdbId: 1, name: "Uno", posterPath: null, year: null }, at(1));
    await recordFicha(userId, { kind: "MOVIE", tmdbId: 2, name: "Dos", posterPath: null, year: null }, at(2));
    await recordFicha(userId, { kind: "MOVIE", tmdbId: 3, name: "Tres", posterPath: null, year: null }, at(3));
    const [, middle] = await getRecentFichas(userId);
    await removeFicha(userId, middle.kind, middle.tmdbId);
    assert.deepEqual((await getRecentFichas(userId)).map((ficha) => ficha.tmdbId), [3, 1]);
    await restoreFichas(userId, [middle]);
    assert.deepEqual((await getRecentFichas(userId)).map((ficha) => ficha.tmdbId), [3, 2, 1]);
  });

  it("«Borrar» empties the row and «Deshacer» brings all of it back", async () => {
    const removed = await clearFichas(userId);
    assert.deepEqual(removed.map((ficha) => ficha.tmdbId), [3, 2, 1]);
    assert.deepEqual(await getRecentFichas(userId), []);
    await restoreFichas(userId, removed);
    assert.deepEqual((await getRecentFichas(userId)).map((ficha) => ficha.tmdbId), [3, 2, 1]);
  });
});
