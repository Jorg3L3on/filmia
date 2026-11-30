import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq } from "drizzle-orm";
import { runLabAction } from "@/app/actions/lab-admin";
import { appSetting, db } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { labRankingLabels } from "@/lib/lab/rankings";
import { LAB_SETTING, isCountsOnly } from "@/lib/lab/report";
import { readLabReport, runLab, storeLabReport } from "@/lib/lab/run";
import { forgetParaTiCaches } from "@/lib/para-ti/store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";
import { CINEFILA, LAB_GENRE_NAMES, NINA, labWatchedAt } from "../../../scripts/fixtures/lab-accounts";

describeWithDb("El laboratorio on the database (FIL-I65-1)", () => {
  const seed = seeder("t-lab");
  const accounts: Record<"nina" | "cinefila", string> = { nina: "", cinefila: "" };
  const names: string[] = [];
  let previous: unknown = undefined;

  before(async () => {
    previous = (await db.query.appSetting.findFirst({ where: eq(appSetting.key, LAB_SETTING) }))?.value;
    for (const [key, account] of [["nina", NINA], ["cinefila", CINEFILA]] as const) {
      const userId = await seed.user(account.name.split(" ")[0]!, account.platforms);
      accounts[key] = userId;
      let watched = 0;
      for (const film of account.films) {
        names.push(film.name);
        const { catalogId } = await seed.film({ name: film.name, year: film.year, genres: film.genres.map((id) => LAB_GENRE_NAMES[id]!), platforms: account.platforms });
        if (film.rating != null) {
          await seed.title(userId, catalogId, { watchedAt: labWatchedAt(watched), rating: film.rating });
          watched += 1;
        } else {
          await seed.title(userId, catalogId);
          await seed.queue(userId, catalogId, watched);
        }
      }
    }
    forgetParaTiCaches();
  });

  after(async () => {
    if (previous === undefined) await db.delete(appSetting).where(eq(appSetting.key, LAB_SETTING));
    else await db.update(appSetting).set({ value: previous }).where(eq(appSetting.key, LAB_SETTING));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("tests both fake accounts with every ranking and hides each saved title once", async () => {
    const report = await runLab({ userIds: Object.values(accounts), budgetMs: Number.POSITIVE_INFINITY });
    assert.equal(report.accounts, 2);
    assert.equal(report.skipped, 0);
    assert.deepEqual(report.rankings.map((row) => row.id), ["para-ti-hoy", "lectura", "imdb", "popularidad", "lectura-5", "lectura-5-ruido"]);
    for (const row of report.rankings) {
      assert.equal(row.hidden, 60);
      assert.equal(row.accounts, 2);
      assert.ok(row.top3 <= row.top10 && row.top10 <= row.firstScreen && row.firstScreen <= row.top50 && row.top50 <= row.hidden);
    }
    // An account under the minimum is not tested.
    assert.equal((await runLab({ userIds: Object.values(accounts), minSaved: 31 })).accounts, 0);
  });

  it("stores counts only: no title, email or id reaches AppSetting", async () => {
    const report = await runLab({ userIds: [accounts.cinefila], budgetMs: Number.POSITIVE_INFINITY });
    await storeLabReport(report);
    const stored = (await db.query.appSetting.findFirst({ where: eq(appSetting.key, LAB_SETTING) }))!.value;
    assert.ok(isCountsOnly(stored, labRankingLabels()));
    const text = JSON.stringify(stored);
    for (const name of names) assert.ok(!text.includes(name), `stored report names a film`);
    for (const userId of Object.values(accounts)) assert.ok(!text.includes(userId));
    assert.ok(!/@|[0-9a-f]{32}/.test(text), "stored report holds an email or a catalog id");
    assert.deepEqual(await readLabReport(), stored);
    await assert.rejects(storeLabReport({ ...report, rankings: [{ ...report.rankings[0]!, label: "El Padrino" }] }));
  });

  it("refuses a non-admin session and runs nothing", async () => {
    process.env.ADMIN_EMAILS = "jorge@admin.test";
    await db.delete(appSetting).where(eq(appSetting.key, LAB_SETTING));
    const result = await runAsUser(accounts.nina, () => runLabAction(null, new FormData()));
    assert.deepEqual(result, { ok: false, error: "Solo el admin puede correr el laboratorio." });
    assert.equal(await db.query.appSetting.findFirst({ where: eq(appSetting.key, LAB_SETTING) }), undefined);
    const anonymous = await runAsUser(null, () => runLabAction(null, new FormData()));
    assert.equal(anonymous.ok, false);
  });
});
