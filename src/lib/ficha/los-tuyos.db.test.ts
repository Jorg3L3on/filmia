import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, it } from "node:test";
import { eq } from "drizzle-orm";
import { db, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { seeder } from "@/lib/test-support/seed";
import { losTuyosOf } from "./los-tuyos";

const seed = seeder("tuyos");

describeWithDb("Los tuyos: quien comparte lista contigo y también la vio (FIL-I95-4)", () => {
  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("muestra al dueño y a los miembros con su calificación, y nunca su reseña", async () => {
    const yo = await seed.user("Yo");
    const pareja = await seed.user("Pareja");
    const amiga = await seed.user("Amiga");
    const film = await seed.film({ name: "Barbie" });
    await seed.collection(yo, "Juntos", [{ userId: pareja, role: "EDITOR" }, { userId: amiga, role: "VIEWER" }]);
    await seed.title(yo, film.catalogId, { watchedAt: new Date(), rating: 7 });
    const parejaTitle = await seed.title(pareja, film.catalogId, { watchedAt: new Date(), rating: 9 });
    await db.update(titles).set({ review: "secreto de pareja" }).where(eq(titles.id, parejaTitle));
    await seed.title(amiga, film.catalogId, { watchedAt: new Date(), rating: 6 });

    const rows = await losTuyosOf(yo, film.catalogId);
    assert.deepEqual(
      rows.map((row) => [row.name, row.rating]),
      [["Pareja", 9], ["Amiga", 6]],
    );
    assert.equal(JSON.stringify(rows).includes("secreto"), false);
    assert.ok(!rows.some((row) => row.userId === yo));

    // The list's owner is also found from the member's side.
    const desdeLaPareja = await losTuyosOf(pareja, film.catalogId);
    assert.deepEqual(desdeLaPareja.map((row) => row.name).sort(), ["Amiga", "Yo"]);
  });

  it("no ve a quien no comparte lista, ni a quien solo la tiene en Quiero ver", async () => {
    const yo = await seed.user("Yo");
    const ajena = await seed.user("Ajena");
    const otra = await seed.user("Otra");
    const film = await seed.film({ name: "Oppenheimer" });
    // Ajena and Otra share a list with each other, not with me.
    await seed.collection(ajena, "De ellas", [{ userId: otra, role: "EDITOR" }]);
    // My own list has no members: it shares with nobody.
    await seed.collection(yo, "Solo mía");
    await seed.title(yo, film.catalogId, { watchedAt: new Date(), rating: 8 });
    await seed.title(ajena, film.catalogId, { watchedAt: new Date(), rating: 10 });
    await seed.title(otra, film.catalogId, { watchedAt: new Date(), rating: 3 });
    await seed.queue(ajena, film.catalogId);

    assert.deepEqual(await losTuyosOf(yo, film.catalogId), []);
    assert.deepEqual(await losTuyosOf(ajena, film.catalogId).then((rows) => rows.map((row) => row.name)), ["Otra"]);
  });

  it("deja fuera a quien comparte lista pero no la vio", async () => {
    const yo = await seed.user("Yo");
    const pareja = await seed.user("Pareja");
    const film = await seed.film({ name: "Cónclave" });
    await seed.collection(yo, "Juntos", [{ userId: pareja, role: "EDITOR" }]);
    await seed.title(yo, film.catalogId, { watchedAt: new Date(), rating: 8 });
    await seed.title(pareja, film.catalogId, {});

    assert.deepEqual(await losTuyosOf(yo, film.catalogId), []);
  });

  it("incluye a quien la vio sin calificarla, con calificación vacía", async () => {
    const yo = await seed.user("Yo");
    const pareja = await seed.user("Pareja");
    const film = await seed.film({ name: "Wonka" });
    await seed.collection(pareja, "Juntos", [{ userId: yo, role: "VIEWER" }]);
    await seed.title(pareja, film.catalogId, { watchedAt: new Date() });

    const rows = await losTuyosOf(yo, film.catalogId);
    assert.deepEqual(rows.map((row) => [row.name, row.rating]), [["Pareja", null]]);
  });
});
