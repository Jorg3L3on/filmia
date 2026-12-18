import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { inArray } from "drizzle-orm";
import { db, filmiaLists } from "@/db";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";
import {
  saveFilmiaListAsAdmin,
  searchFilmiaListTitlesAsAdmin,
  setFilmiaListPublishedAsAdmin,
  slugifyFilmiaList,
} from "@/lib/filmia-lists/admin";
import { getFilmiaListBySlug, getPublishedFilmiaLists } from "@/lib/filmia-lists/store";

const TAG = "fil-i82-4";
const ADMIN = { email: `admin@${TAG}.test` };
const NOBODY = { email: `normal@${TAG}.test` };

describe("Listas de Filmia · slug", () => {
  it("turns a name into a plain slug", () => {
    assert.equal(slugifyFilmiaList("Las favoritas de 2025 de Ana Pérez"), "las-favoritas-de-2025-de-ana-perez");
    assert.equal(slugifyFilmiaList("  ¡¿?!  "), "lista");
  });
});

describeWithDb("Listas de Filmia · editor de /admin", () => {
  const seed = seeder(TAG);
  const created: string[] = [];
  const films: string[] = [];
  let previousAdmins: string | undefined;

  before(async () => {
    previousAdmins = process.env.ADMIN_EMAILS;
    process.env.ADMIN_EMAILS = ADMIN.email;
    for (const name of ["Zeta fil-i82-4", "Alfa fil-i82-4", "Beta fil-i82-4"]) films.push((await seed.film({ name })).catalogId);
  });

  after(async () => {
    if (created.length) await db.delete(filmiaLists).where(inArray(filmiaLists.id, created));
    await seed.cleanup();
    process.env.ADMIN_EMAILS = previousAdmins;
  });

  it("refuses anyone who is not the admin", async () => {
    const result = await saveFilmiaListAsAdmin(NOBODY, { name: "X", source: "SELECCION", catalogIds: [] });
    assert.equal(result.ok, false);
    assert.deepEqual(await searchFilmiaListTitlesAsAdmin(NOBODY, "fil-i82-4"), []);
  });

  it("does not save a «lo dijo» without person, source and link; a «selección» does not ask for them", async () => {
    const missing = await saveFilmiaListAsAdmin(ADMIN, { name: `Lo dijo ${TAG}`, source: "DIJO", catalogIds: [] });
    assert.equal(missing.ok, false);
    assert.ok(!missing.ok && missing.problems.some((problem) => /enlace/.test(problem)));
    const noHttps = await saveFilmiaListAsAdmin(ADMIN, {
      name: `Lo dijo ${TAG}`,
      source: "DIJO",
      saidBy: "Persona",
      sourceName: "Fuente",
      sourceUrl: "http://example.com",
      catalogIds: [],
    });
    assert.equal(noHttps.ok, false);
    const seleccion = await saveFilmiaListAsAdmin(ADMIN, { name: `Selección ${TAG}`, source: "SELECCION", catalogIds: [] });
    assert.ok(seleccion.ok);
    created.push(seleccion.id);
  });

  it("searches, adds and orders titles by hand and saves a draft", async () => {
    const hits = await searchFilmiaListTitlesAsAdmin(ADMIN, "fil-i82-4");
    assert.deepEqual(new Set(hits.map((hit) => hit.catalogId)), new Set(films));
    const order = [films[1]!, films[2]!, films[0]!];
    const saved = await saveFilmiaListAsAdmin(ADMIN, {
      name: `Las favoritas ${TAG}`,
      source: "DIJO",
      saidBy: "Directora de Prueba",
      sourceName: "Entrevista de prueba",
      sourceUrl: `https://example.com/${TAG}`,
      catalogIds: order,
    });
    assert.ok(saved.ok);
    created.push(saved.id);
    const draft = await getFilmiaListBySlug(saved.slug, { includeDrafts: true });
    assert.equal(draft?.publishedAt, null);
    assert.deepEqual(draft?.items.map((item) => item.catalogId), order);
    assert.equal(await getFilmiaListBySlug(saved.slug), null);

    const reordered = await saveFilmiaListAsAdmin(ADMIN, {
      id: saved.id,
      name: `Las favoritas ${TAG}`,
      source: "DIJO",
      saidBy: "Directora de Prueba",
      sourceName: "Entrevista de prueba",
      sourceUrl: `https://example.com/${TAG}`,
      catalogIds: [films[0]!, films[1]!],
    });
    assert.ok(reordered.ok && reordered.slug === saved.slug);
    const again = await getFilmiaListBySlug(saved.slug, { includeDrafts: true });
    assert.deepEqual(again?.items.map((item) => item.catalogId), [films[0], films[1]]);
  });

  it("publishing shows it in Listas and unpublishing takes it away", async () => {
    const empty = await saveFilmiaListAsAdmin(ADMIN, { name: `Vacía ${TAG}`, source: "SELECCION", catalogIds: [] });
    assert.ok(empty.ok);
    created.push(empty.id);
    assert.equal((await setFilmiaListPublishedAsAdmin(ADMIN, empty.id, true)).ok, false);

    const list = await saveFilmiaListAsAdmin(ADMIN, { name: `Publicable ${TAG}`, source: "SELECCION", catalogIds: films });
    assert.ok(list.ok);
    created.push(list.id);
    assert.equal((await setFilmiaListPublishedAsAdmin(NOBODY, list.id, true)).ok, false);
    assert.ok((await setFilmiaListPublishedAsAdmin(ADMIN, list.id, true)).ok);
    assert.ok((await getPublishedFilmiaLists()).some((row) => row.id === list.id));
    assert.ok(await getFilmiaListBySlug(list.slug));

    // Saving a published list keeps it published.
    assert.ok((await saveFilmiaListAsAdmin(ADMIN, { id: list.id, name: `Publicable ${TAG}`, source: "SELECCION", catalogIds: films })).ok);
    assert.ok((await getPublishedFilmiaLists()).some((row) => row.id === list.id));

    assert.ok((await setFilmiaListPublishedAsAdmin(ADMIN, list.id, false)).ok);
    assert.ok(!(await getPublishedFilmiaLists()).some((row) => row.id === list.id));
    assert.equal(await getFilmiaListBySlug(list.slug), null);
  });
  it("keeps Claude's doubtful titles «por confirmar» and refuses to publish until they are confirmed (FIL-I82-5)", async () => {
    const list = await saveFilmiaListAsAdmin(ADMIN, {
      name: `Borrador ${TAG}`,
      source: "SELECCION",
      catalogIds: films,
      pendingIds: [films[2]!],
    });
    assert.ok(list.ok);
    created.push(list.id);
    const draft = await getFilmiaListBySlug(list.slug, { includeDrafts: true });
    assert.deepEqual(draft?.items.map((item) => item.pending), [false, false, true]);
    const refused = await setFilmiaListPublishedAsAdmin(ADMIN, list.id, true);
    assert.ok(!refused.ok && refused.problems.some((problem) => /por confirmar/.test(problem)));
    assert.ok(!(await getPublishedFilmiaLists()).some((row) => row.id === list.id));

    assert.ok((await saveFilmiaListAsAdmin(ADMIN, { id: list.id, name: `Borrador ${TAG}`, source: "SELECCION", catalogIds: films, pendingIds: [] })).ok);
    assert.ok((await setFilmiaListPublishedAsAdmin(ADMIN, list.id, true)).ok);
    assert.equal((await getFilmiaListBySlug(list.slug))?.items.length, 3);
  });
});
