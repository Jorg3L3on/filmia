import { describeWithDb } from "@/lib/test-support/local-db";

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq } from "drizzle-orm";
import { catalog, db, titles, users } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { getRecentFichas } from "@/lib/history/fichas";
import { getRecentPeople } from "@/lib/history/people";
import { recordOpenedNote } from "@/lib/history/record-opened";

describeWithDb("what a page notes when it opens (FIL-135)", () => {
  const userId = "user-fil-135-historial";
  const otherId = "user-fil-135-otra";
  const catalogId = "catalog-fil-135";
  const titleId = "title-fil-135";
  const clean = async () => {
    for (const id of [userId, otherId]) await db.delete(users).where(eq(users.id, id));
    await db.delete(catalog).where(eq(catalog.id, catalogId));
  };

  before(async () => {
    await clean();
    await db.insert(users).values([
      { id: userId, email: "fil-135@filmia.test", name: "Historial" },
      { id: otherId, email: "fil-135-otra@filmia.test", name: "Otra" },
    ]);
    await db.insert(catalog).values({ id: catalogId, kind: "MOVIE", tmdbId: 899_135_001, name: "Mi película", year: 2024 });
    await db.insert(titles).values({ id: titleId, userId, catalogId });
  });

  after(async () => {
    await clean();
    await closeLocalPg();
  });

  it("notes an own ficha by its id, a preview by what it shows, and a person", async () => {
    await recordOpenedNote(userId, { ficha: { titleId } });
    await recordOpenedNote(userId, { ficha: { kind: "SERIES", tmdbId: 899_135_002, name: "Una serie", posterPath: null, year: 2020 } });
    await recordOpenedNote(userId, { person: { tmdbPersonId: 135, name: "Directora", profilePath: "/a.jpg", role: "director", roleLabel: null } });
    assert.deepEqual((await getRecentFichas(userId)).map((ficha) => ficha.name).sort(), ["Mi película", "Una serie"]);
    const [person] = await getRecentPeople(userId);
    assert.equal(person.name, "Directora");
    assert.equal(person.roleLabel, "Dirección");
  });

  it("ignores somebody else's ficha and notes that say nothing", async () => {
    await recordOpenedNote(otherId, { ficha: { titleId } });
    for (const note of [null, "x", [], {}, { ficha: null }, { ficha: { titleId: 3 } }, { person: { name: "Sin id", role: "director" } }, { person: { tmdbPersonId: 1, name: "x", role: "jefe" } }]) {
      await recordOpenedNote(otherId, note);
    }
    assert.deepEqual(await getRecentFichas(otherId), []);
    assert.deepEqual(await getRecentPeople(otherId), []);
  });
});
