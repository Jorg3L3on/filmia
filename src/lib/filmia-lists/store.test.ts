import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { describeWithDb } from "@/lib/test-support/local-db";
import { inArray } from "drizzle-orm";
import { db, filmiaLists } from "@/db";
import { seeder } from "@/lib/test-support/seed";
import { FILMIA_SAMPLE_LISTS } from "@/lib/filmia-lists/sample";
import { getFilmiaListBySlug, getPublishedFilmiaLists, upsertFilmiaList } from "@/lib/filmia-lists/store";

const TAG = "fl45";

describeWithDb("Listas de Filmia · store", () => {
  const seed = seeder(TAG);
  const ids = FILMIA_SAMPLE_LISTS.map((list) => `${TAG}-${list.id}`);
  const slug = (list: (typeof FILMIA_SAMPLE_LISTS)[number]) => `${TAG}-${list.slug}`;

  before(async () => {
    const films = [];
    for (const name of ["Uno", "Dos", "Tres", "Cuatro"]) films.push((await seed.film({ name })).catalogId);
    const [dijo, seleccion] = FILMIA_SAMPLE_LISTS;
    await upsertFilmiaList({ ...dijo, id: `${TAG}-${dijo.id}`, slug: slug(dijo), publishedAt: new Date(), catalogIds: films });
    await upsertFilmiaList({
      ...seleccion,
      id: `${TAG}-${seleccion.id}`,
      slug: slug(seleccion),
      publishedAt: null,
      catalogIds: films.slice(0, 2),
    });
  });

  after(async () => {
    await db.delete(filmiaLists).where(inArray(filmiaLists.id, ids));
    await seed.cleanup();
  });

  it("reads a sample list with its titles in order and its source", async () => {
    const [dijo] = FILMIA_SAMPLE_LISTS;
    const list = await getFilmiaListBySlug(slug(dijo));
    assert.ok(list);
    assert.equal(list.source, "DIJO");
    assert.equal(list.saidBy, dijo.saidBy);
    assert.equal(list.sourceUrl, dijo.sourceUrl);
    assert.deepEqual(list.items.map((item) => item.name), ["Uno", "Dos", "Tres", "Cuatro"]);
  });

  it("hides drafts from everyone but the admin", async () => {
    const [, seleccion] = FILMIA_SAMPLE_LISTS;
    assert.equal(await getFilmiaListBySlug(slug(seleccion)), null);
    const draft = await getFilmiaListBySlug(slug(seleccion), { includeDrafts: true });
    assert.equal(draft?.items.length, 2);
    const published = (await getPublishedFilmiaLists()).filter((list) => ids.includes(list.id));
    assert.deepEqual(published.map((list) => [list.id, list.itemCount, list.posters.length]), [[ids[0], 4, 3]]);
  });

  it("refuses a «lo dijo» without its link", async () => {
    await assert.rejects(
      upsertFilmiaList({ id: `${TAG}-bad`, slug: `${TAG}-bad`, name: "X", source: "DIJO", saidBy: "A", sourceName: "B", publishedAt: null, catalogIds: [] }),
      /enlace/,
    );
  });
});
