import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import Module from "node:module";
import { after, before, it } from "node:test";
import { eq } from "drizzle-orm";
import { db, juegoSalas } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

// Next resolves `server-only` by itself; outside it there is nothing to load.
const resolver = Module as unknown as { _resolveFilename: (request: string, ...rest: unknown[]) => string };
const original = resolver._resolveFilename;
resolver._resolveFilename = (request, ...rest) => original(request === "server-only" ? "next/dist/compiled/server-only/empty" : request, ...rest);

/** 09-1: opening a room closes the one before, so it only happens when the page said which one. */
describeWithDb("Abrir una sala con otra abierta (FIL-142)", () => {
  const seed = seeder("t-abrir-sala");
  let ana = "";
  let abrirSala: typeof import("@/app/sala/actions").abrirSala;
  let salas: typeof import("@/lib/juegos/sala/salas").salas;

  /** The action redirects to the new room when it opens one. */
  const abre = async (cierra: string | null) => {
    try {
      return await runAsUser(ana, () => abrirSala(null, cierra));
    } catch (error) {
      const digest = (error as { digest?: string }).digest ?? "";
      assert.match(digest, /^NEXT_REDIRECT/, String(error));
      return "abrió" as const;
    }
  };

  /** Ana's rooms by id: the code of a closed room is free again, so the next one may draw the same word (FIL-159). */
  const abiertas = async () => (await db.select({ id: juegoSalas.id }).from(juegoSalas).where(eq(juegoSalas.hostUserId, ana))).map((sala) => sala.id);

  before(async () => {
    ({ abrirSala } = await import("@/app/sala/actions"));
    ({ salas } = await import("@/lib/juegos/sala/salas"));
    ana = await seed.user("Ana");
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("a page that does not know about the open room does not close it", async () => {
    assert.equal(await abre(null), "abrió");
    const primera = (await salas.mia(ana))!;
    assert.ok(primera);
    const antes = await abiertas();
    assert.equal(antes.length, 1);

    const respuesta = await abre(null);
    assert.deepEqual(respuesta, { ok: false, error: "Ya tienes una sala abierta.", abierta: primera });
    assert.equal(await salas.mia(ana), primera, "it is still open");
    assert.notEqual(await abre("ZZZZ"), "abrió", "naming another one does not close it either");

    assert.deepEqual(await abiertas(), antes, "and it is the same room");

    assert.equal(await abre(primera), "abrió");
    const ahora = await abiertas();
    assert.equal(ahora.length, 1, "the one before is closed");
    assert.notEqual(ahora[0], antes[0], "and this is a new room");
  });
});
