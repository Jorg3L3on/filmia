import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { appSetting, catalog, catalogDna, db } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { fakeAiClient } from "@/lib/adn/fake-reader";
import { ADN_JOB, dueDnaTitles, runAdnReader } from "@/lib/adn/store";
import { DNA_SCHEMA_VERSION, TRAIT_COUNT } from "@/lib/adn/traits";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("ADN reader on the database (FIL-I65-2)", () => {
  const seed = seeder("t-adn");
  const ids: string[] = [];
  let userId = "";

  before(async () => {
    userId = await seed.user("Lectora", ["NETFLIX"]);
    for (const [name, genres] of [
      ["Comedia del laboratorio", ["Comedia"]],
      ["Terror del laboratorio", ["Terror"]],
      ["Animada del laboratorio", ["Animación", "Familia"]],
    ] as const) {
      const { catalogId } = await seed.film({ name, genres: [...genres], platforms: ["NETFLIX"] });
      ids.push(catalogId);
      await seed.title(userId, catalogId, { watchedAt: new Date("2026-10-01"), rating: 9 });
    }
    await db.delete(appSetting).where(eq(appSetting.key, `gusto.${ADN_JOB}`));
  });

  after(async () => {
    await db.delete(appSetting).where(eq(appSetting.key, `gusto.${ADN_JOB}`));
    await db.delete(catalogDna).where(inArray(catalogDna.catalogId, ids));
    await seed.cleanup();
    await closeLocalPg();
  });

  /** Run the job until the fake batches are collected; only this suite's titles count. */
  const ours = async () =>
    db.select().from(catalogDna).where(inArray(catalogDna.catalogId, ids));

  it("sends nothing with the AI switch off", async () => {
    for (const state of [{ state: "off" }, { state: "no-key" }, { state: "paused", reason: "Anthropic 402" }] as const) {
      const fake = fakeAiClient(state);
      const summary = await runAdnReader(fake.client);
      assert.equal(summary.sent, 0);
      assert.equal(fake.submitted.length, 0);
      assert.equal(summary.state, state.state);
    }
    assert.equal((await ours()).length, 0);
  });

  it("reads every due title with opaque custom ids and no user data, then nothing is due", async () => {
    const fake = fakeAiClient();
    const sent = await runAdnReader(fake.client);
    assert.equal(sent.state, "sent");
    const mine = fake.submitted.filter((request) => ids.some((id) => JSON.stringify(request).includes(id)) || /laboratorio/.test(JSON.stringify(request)));
    assert.equal(mine.length, 3);
    for (const request of fake.submitted) {
      assert.match(request.custom_id, /^adn-\d+$/);
      const text = JSON.stringify(request);
      assert.ok(!text.includes(userId) && !text.includes("@filmia.test"), "a request carries user data");
    }
    const collected = await runAdnReader(fake.client);
    assert.ok(collected.saved >= 3);
    const rows = await ours();
    assert.equal(rows.length, 3);
    for (const row of rows) {
      assert.equal(row.traits.length, TRAIT_COUNT);
      assert.equal(row.schemaVersion, DNA_SCHEMA_VERSION);
    }
    const due = await dueDnaTitles(100_000);
    assert.ok(!due.some((title) => ids.includes(title.catalogId)));
  });

  it("queues a title again when its facts change", async () => {
    await db.update(catalog).set({ overview: "Una sinopsis nueva." }).where(eq(catalog.id, ids[0]!));
    const due = await dueDnaTitles(100_000);
    assert.ok(due.some((title) => title.catalogId === ids[0]));
    assert.ok(!due.some((title) => title.catalogId === ids[1]));
  });
});
