import "@/lib/test-support/node-async-local-storage";

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { closeLocalPg } from "@/db/local-pg";
import { sharedCompatAppHref, sharedListAppHref, sharedReviewAppHref } from "@/lib/share-app-href";
import { compatShareId, signShareToken } from "@/lib/share-token";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";
import { WATCHLIST_SLUG } from "@/lib/lists";

process.env.AUTH_SECRET ??= "solo-para-esta-prueba-0123456789abcdef";

describeWithDb("«Abrir en Filmia» on a shared link (FIL-144)", () => {
  const seed = seeder("t-share-href");
  let owner = "";
  let other = "";

  before(async () => {
    owner = await seed.user("Olga");
    other = await seed.user("Beto");
  });
  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("opens the list for its people only; the rest go to Inicio, valid or not", async () => {
    const { id: listId } = await seed.listOf(owner, WATCHLIST_SLUG);
    const token = signShareToken("lista", listId)!;
    assert.equal(await runAsUser(owner, () => sharedListAppHref(token)), `/listas/${listId}`);
    assert.equal(await runAsUser(other, () => sharedListAppHref(token)), "/");
    assert.equal(await runAsUser(other, () => sharedListAppHref(`${listId}.aaaaaaaaaaaaaaaaaaaaaa`)), "/");
    const compat = signShareToken("compat", compatShareId(listId, "personaprueba1", "personaprueba2"))!;
    assert.equal(await runAsUser(owner, () => sharedCompatAppHref(compat)), `/listas/${listId}/juntos`);
    assert.equal(await runAsUser(other, () => sharedCompatAppHref(compat)), "/");
  });

  it("opens the film of a review, never the author's own copy", async () => {
    const film = await seed.film({ name: "Marea alta" });
    const titleId = await seed.title(owner, film.catalogId, { rating: 8 });
    const token = signShareToken("resena", titleId)!;
    assert.equal(await runAsUser(other, () => sharedReviewAppHref(token)), `/titulos/tmdb/pelicula/${film.tmdbId}`);
  });
});
