import assert from "node:assert/strict";
import { after, afterEach, it } from "node:test";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import * as reviewImage from "@/app/compartir/resena/[token]/opengraph-image";
import { GET as reviewGet } from "@/app/compartir/resena/[token]/tarjeta/route";
import * as titleImage from "@/app/compartir/titulo/[token]/opengraph-image";
import { GET as titleGet } from "@/app/compartir/titulo/[token]/tarjeta/route";
import { catalog, db, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { getSharedReview, getSharedTitle } from "@/lib/share";
import { reviewCardVersion, titleCardVersion } from "@/lib/share-card-version";
import { signShareToken } from "@/lib/share-token";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

process.env.AUTH_SECRET ??= "solo-para-pruebas";

const seed = seeder("tarjeta");
const NEVER_KEPT = "public, max-age=0, must-revalidate";
const realFetch = globalThis.fetch;

/** TMDB's image host: a photo-like poster, or down. */
const posterHost = async (up: boolean) => {
  const poster = await sharp({
    create: { width: 500, height: 750, channels: 3, background: "#456", noise: { type: "gaussian", mean: 128, sigma: 20 } },
  }).jpeg().toBuffer();
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith("https://image.tmdb.org/")) return realFetch(input, init);
    if (!up) throw new TypeError("fetch failed");
    return new Response(new Uint8Array(poster), { headers: { "content-type": "image/jpeg" } });
  }) as typeof fetch;
};

const context = (token: string) => ({ params: Promise.resolve({ token }) });
const card = (get: typeof reviewGet, token: string, v?: string) =>
  get(new Request(`https://filmia.test/tarjeta${v ? `?v=${v}` : ""}`), context(token));

const watched = async () => {
  const user = await seed.user("Ana");
  const film = await seed.film({ name: "Aftersun" });
  const id = await seed.title(user, film.catalogId, { watchedAt: new Date(), rating: 9 });
  await db.update(titles).set({ review: "Una joya." }).where(eq(titles.id, id));
  return { id, catalogId: film.catalogId };
};

describeWithDb("La tarjeta de «Compartir» (FIL-118)", () => {
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("es un JPEG de 1200×630, igual que lo que anuncia la página, y pesa mucho menos que el PNG", async () => {
    await posterHost(true);
    const { id, catalogId } = await watched();
    const images = [
      [reviewImage, signShareToken("resena", id)],
      [titleImage, signShareToken("titulo", catalogId)],
      [titleImage, "no-existe.xxxxxxxxxxxxxxxxxxxxxx"],
    ] as const;
    for (const [image, token] of images) {
      const response = await image.default(context(token));
      const bytes = Buffer.from(await response.arrayBuffer());
      const { format, width, height } = await sharp(bytes).metadata();
      assert.deepEqual([format, width, height], ["jpeg", image.size.width, image.size.height]);
      assert.equal(response.headers.get("content-type"), image.contentType);
      assert.equal(response.headers.get("cache-control"), NEVER_KEPT);
      assert.ok(bytes.length * 2 < (await sharp(bytes).png().toBuffer()).length);
    }
  });

  it("la reseña solo se guarda con la versión de lo que dice hoy, y solo en el teléfono", async () => {
    await posterHost(true);
    const { id } = await watched();
    const token = signShareToken("resena", id);
    const before = reviewCardVersion((await getSharedReview(token))!);
    assert.equal((await card(reviewGet, token, before)).headers.get("cache-control"), "private, max-age=86400");
    assert.equal((await card(reviewGet, token)).headers.get("cache-control"), NEVER_KEPT);

    for (const edit of [{ review: "Una joya. La volvería a ver." }, { rating: 6 }]) {
      const old = reviewCardVersion((await getSharedReview(token))!);
      await db.update(titles).set(edit).where(eq(titles.id, id));
      const now = reviewCardVersion((await getSharedReview(token))!);
      assert.notEqual(now, old);
      assert.equal((await card(reviewGet, token, old)).headers.get("cache-control"), NEVER_KEPT);
      assert.equal((await card(reviewGet, token, now)).headers.get("cache-control"), "private, max-age=86400");
    }
  });

  it("la del título cambia con los datos del catálogo", async () => {
    await posterHost(true);
    const { catalogId } = await watched();
    const token = signShareToken("titulo", catalogId);
    for (const edit of [{ overview: "Unas vacaciones." }, { posterPath: "/otro.jpg" }, { name: "Aftersun 2" }, { year: 1999 }]) {
      const old = titleCardVersion((await getSharedTitle(token))!);
      await db.update(catalog).set(edit).where(eq(catalog.id, catalogId));
      const now = titleCardVersion((await getSharedTitle(token))!);
      assert.notEqual(now, old);
      assert.equal((await card(titleGet, token, old)).headers.get("cache-control"), NEVER_KEPT);
      assert.equal((await card(titleGet, token, now)).headers.get("cache-control"), "public, max-age=86400, s-maxage=86400");
    }
  });

  it("sin póster (TMDB caído) sale, pero no se guarda", async () => {
    await posterHost(false);
    const { id } = await watched();
    const token = signShareToken("resena", id);
    const response = await card(reviewGet, token, reviewCardVersion((await getSharedReview(token))!));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), NEVER_KEPT);
  });

  it("un enlace sin firma válida, o firmado para otra cosa, es 404", async () => {
    const { id, catalogId } = await watched();
    assert.equal((await card(reviewGet, `${id}.AAAAAAAAAAAAAAAAAAAAAA`)).status, 404);
    assert.equal((await card(reviewGet, signShareToken("titulo", id))).status, 404);
    assert.equal((await card(titleGet, signShareToken("resena", catalogId))).status, 404);
  });
});
