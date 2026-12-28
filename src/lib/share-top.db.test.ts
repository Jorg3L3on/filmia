import "@/lib/test-support/node-async-local-storage";

import assert from "node:assert/strict";
import { after, afterEach, before, it } from "node:test";
import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import * as preview from "@/app/compartir/top/[token]/opengraph-image";
import { GET } from "@/app/compartir/top/[token]/historia/route";
import { storyBackground, storyHead } from "@/app/compartir/top/[token]/top-card";
import { catalog, db, listItems, lists } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { sharedTopAppHref } from "@/lib/share-app-href";
import { topCardVersion } from "@/lib/share-card-version";
import { TOP_IMAGE_INCOMPLETE } from "@/lib/share-top";
import { getShareableTops, getSharedTop } from "@/lib/share-top-store";
import { signShareToken } from "@/lib/share-token";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

process.env.AUTH_SECRET ??= "solo-para-pruebas";

const seed = seeder("t-top");
const NEVER_KEPT = "public, max-age=0, must-revalidate";
const realFetch = globalThis.fetch;

const solid = (background: string) =>
  sharp({ create: { width: 390, height: 585, channels: 3, background } }).jpeg().toBuffer();

/** TMDB's image host: a poster, or down. */
const posterHost = async (up: boolean) => {
  const poster = await solid("#357");
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith("https://image.tmdb.org/")) return realFetch(input, init);
    if (!up) throw new TypeError("fetch failed");
    return new Response(new Uint8Array(poster), { headers: { "content-type": "image/jpeg" } });
  }) as typeof fetch;
};

/** A top of `count` films, saved in an order that is neither the name's nor the insertion's. */
const topOf = async (userId: string, year: number, count: number) => {
  const id = createId();
  await db.insert(lists).values({ id, userId, name: `Mi top de ${year}`, kind: "YEAR_TOP", slug: `top-${year}-${id}`, year });
  const catalogIds: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const film = await seed.film({ name: `Película ${count - index}`, year });
    await seed.title(userId, film.catalogId, { watchedAt: new Date(), rating: 9 });
    await db.insert(listItems).values({ listId: id, catalogId: film.catalogId, position: count - index });
    catalogIds.unshift(film.catalogId);
  }
  return { id, catalogIds, token: signShareToken("top", id) };
};

const context = (token: string) => ({ params: Promise.resolve({ token }) });
const story = (token: string, v?: string) => GET(new Request(`https://filmia.test/historia${v ? `?v=${v}` : ""}`), context(token));

describeWithDb("«Compartir tu top» (FIL-154): qué sale por el enlace y qué por la imagen", () => {
  let ana = "";
  let beto = "";

  before(async () => {
    ana = await seed.user("Ana");
    beto = await seed.user("Beto");
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("da las diez primeras en el orden de la persona, y nada más de ella", async () => {
    const { token, id } = await topOf(ana, 2021, 12);
    const top = await getSharedTop(token);
    assert.deepEqual(Object.keys(top!).sort(), ["films", "owner", "year"]);
    assert.deepEqual([top!.year, top!.owner], [2021, "Ana"]);
    assert.deepEqual(top!.films.map((film) => film.name), Array.from({ length: 10 }, (_, index) => `Película ${index + 1}`));
    assert.deepEqual([...new Set(top!.films.flatMap((film) => Object.keys(film)))].sort(), ["name", "posterPath"]);
    const said = JSON.stringify(top);
    for (const secret of [ana, id, "@", "rating"]) assert.ok(!said.includes(secret), secret);
  });

  it("un enlace alterado, de otra clase, de otra lista o de un top vacío no abre nada", async () => {
    const { token, id } = await topOf(ana, 2020, 1);
    const plain = await seed.collection(ana, "Domingos");
    const empty = await topOf(ana, 2019, 0);
    const bad = [
      id,
      `${id}.${"a".repeat(22)}`,
      `${token}x`,
      signShareToken("lista", id),
      signShareToken("top", plain),
      empty.token,
    ];
    for (const one of bad) {
      assert.equal(await getSharedTop(one), null, one);
      assert.equal((await story(one)).status, 404, one);
    }
    await db.delete(lists).where(eq(lists.id, id));
    assert.equal((await story(token)).status, 404);
  });

  it("la hoja ofrece solo los tops propios que tienen películas, del año más nuevo al más viejo", async () => {
    const carla = await seed.user("Carla");
    await topOf(carla, 2018, 2);
    const newest = await topOf(carla, 2023, 3);
    await topOf(carla, 2022, 0);
    await topOf(beto, 2024, 1);
    const tops = await getShareableTops(carla);
    assert.deepEqual(tops.map((top) => [top.year, top.names.length]), [[2023, 3], [2018, 2]]);
    assert.equal(tops[0]!.path, `/compartir/top/${newest.token}`);
    assert.equal(tops[0]!.version, topCardVersion((await getSharedTop(newest.token))!));
  });

  it("«Abrir en Filmia» lleva a la lista solo a su gente", async () => {
    const { token, id } = await topOf(ana, 2017, 1);
    assert.equal(await runAsUser(ana, () => sharedTopAppHref(token)), `/listas/${id}`);
    assert.equal(await runAsUser(beto, () => sharedTopAppHref(token)), "/");
  });

  it("la imagen es un JPEG de 1080×1920 que solo se guarda con la versión de hoy", async () => {
    await posterHost(true);
    const { token, catalogIds } = await topOf(ana, 2016, 10);
    const before = topCardVersion((await getSharedTop(token))!);
    const response = await story(token, before);
    const { format, width, height } = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    assert.deepEqual([format, width, height], ["jpeg", 1080, 1920]);
    assert.equal(response.headers.get("cache-control"), "private, max-age=86400");
    assert.equal(response.headers.get(TOP_IMAGE_INCOMPLETE), null);
    assert.equal((await story(token)).headers.get("cache-control"), NEVER_KEPT);

    await db.update(catalog).set({ name: "Otro nombre" }).where(eq(catalog.id, catalogIds[0]!));
    assert.notEqual(topCardVersion((await getSharedTop(token))!), before);
    assert.equal((await story(token, before)).headers.get("cache-control"), NEVER_KEPT);
  });

  it("con TMDB caído sale con los nombres, avisa y no se guarda; sin póster en el catálogo no avisa", async () => {
    await posterHost(false);
    const { token, catalogIds } = await topOf(ana, 2015, 3);
    const v = topCardVersion((await getSharedTop(token))!);
    const down = await story(token, v);
    assert.equal(down.status, 200);
    assert.equal(down.headers.get(TOP_IMAGE_INCOMPLETE), "1");
    assert.equal(down.headers.get("cache-control"), NEVER_KEPT);

    for (const id of catalogIds) await db.update(catalog).set({ posterPath: null }).where(eq(catalog.id, id));
    const none = await story(token);
    assert.equal(none.status, 200);
    assert.equal(none.headers.get(TOP_IMAGE_INCOMPLETE), null);
  });

  it("la vista previa del enlace mide 1200×630 y pesa menos de 300 KB, exista o no el top", async () => {
    await posterHost(true);
    const { token } = await topOf(ana, 2014, 10);
    for (const one of [token, "no-existe.xxxxxxxxxxxxxxxxxxxxxx"]) {
      const response = await preview.default(context(one));
      const bytes = Buffer.from(await response.arrayBuffer());
      const { format, width, height } = await sharp(bytes).metadata();
      assert.deepEqual([format, width, height], ["jpeg", 1200, 630]);
      assert.ok(bytes.length < 300 * 1024);
    }
  });

  it("el texto se lee (4.5) sobre cualquier póster, aun uno todo blanco, y no entra en lo que tapan las historias", async () => {
    const white = await solid("#fff");
    const channel = (value: number) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
    const luminance = (r: number, g: number, b: number) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    const paper = luminance(0xf0, 0xf2, 0xf4);
    for (const count of [1, 2, 5, 7, 10]) {
      const head = storyHead(count);
      assert.ok(head >= 250, `${count} películas empiezan en ${head}`);
      const { data, info } = await sharp(await storyBackground(white, head))
        .extract({ left: 0, top: head, width: 1080, height: 1684 - head })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      let worst = Infinity;
      for (let i = 0; i < data.length; i += info.channels * 97) {
        worst = Math.min(worst, (paper + 0.05) / (luminance(data[i]!, data[i + 1]!, data[i + 2]!) + 0.05));
      }
      assert.ok(worst >= 4.5, `${count} películas: contraste ${worst.toFixed(2)}`);
    }
  });
});
