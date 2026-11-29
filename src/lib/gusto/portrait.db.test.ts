import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq } from "drizzle-orm";
import { correctGusto } from "@/app/actions/gusto";
import { db, userTaste } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { collectPortraits, loadPortraitSource } from "@/lib/gusto/jobs-store";
import { loadGustoView } from "@/lib/gusto/view";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("the portrait run respects the person (FIL-I64-3)", () => {
  const seed = seeder("t-retrato");
  let ana = "";
  const names = ["Aterriza como puedas", "Supercool", "Arma fatal", "Clue", "Top Secret"];

  before(async () => {
    ana = await seed.user("Ana", ["NETFLIX"]);
    for (const name of names) {
      const { catalogId } = await seed.film({ name, genres: ["Comedia"] });
      await seed.title(ana, catalogId, { watchedAt: new Date("2026-01-02"), rating: 9 });
    }
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  const answer = () =>
    JSON.stringify({
      veins: [
        { id: "parodia", name: "Parodia sin freno", description: "Chistes visuales.", anchors: [names[0], names[4]], features: { genres: [35], directors: [], decades: [1980], tone: "laugh" } },
        { id: "ensamble", name: "Comedia de ensamble", description: "Grupos.", anchors: [names[1], names[3]], features: { genres: [35], directors: [], decades: [], tone: "laugh" } },
        { id: "policial", name: "Policías y risa", description: "Acción.", anchors: [names[2], "Inventada 2"], features: { genres: [35], directors: [], decades: [], tone: "" } },
        { id: "clasicos", name: "Clásicos", description: "Viejas.", anchors: [names[3], names[0]], features: { genres: [35], directors: [], decades: [], tone: "" } },
      ],
      moods: Object.fromEntries(["reir", "llorar", "miedo", "adrenalina", "pensar"].map((mood) => [mood, { reading: "Algo.", prefer: [], avoid: [] }])),
      never: [],
      explore: [],
    });

  it("with no Claude portrait, «Tu gusto» is the rule-built one", async () => {
    const view = await loadGustoView(ana);
    assert.equal(view.source, "rules");
  });

  it("the request is built from the library only (no name or email), and a corrected line never comes back", async () => {
    const source = await loadPortraitSource(ana);
    const body = JSON.stringify(source.input);
    assert.ok(!body.includes(ana) && !body.includes("@filmia.test") && !body.includes("\"Ana\""));
    assert.equal(source.input.titles.length, names.length);

    assert.equal(await collectPortraits([{ key: ana, text: answer() }], new Date()), 1);
    let view = await loadGustoView(ana);
    assert.equal(view.source, "ai");
    assert.ok(view.tuyo.some((line) => line.key === "vena:parodia"));
    assert.ok(!view.tuyo.some((line) => line.key === "vena:policial"), "a vein with one real anchor is dropped");

    assert.deepEqual(await runAsUser(ana, () => correctGusto("tuyo", "vena:parodia")), { ok: true });
    view = await loadGustoView(ana);
    assert.ok(!view.tuyo.some((line) => line.key === "vena:parodia"), "hidden at once");

    // The next run writes the same vein again: it is dropped before storing.
    assert.equal(await collectPortraits([{ key: ana, text: answer() }], new Date()), 1);
    const row = await db.query.userTaste.findFirst({ where: eq(userTaste.userId, ana) });
    const stored = row?.portrait as { veins: Array<{ id: string }> };
    assert.ok(!stored.veins.some((vein) => vein.id === "parodia"), "not stored again");
    assert.ok(!(await loadGustoView(ana)).tuyo.some((line) => line.key === "vena:parodia"));
  });

  it("an invalid answer keeps the stored portrait", async () => {
    const before = await db.query.userTaste.findFirst({ where: eq(userTaste.userId, ana) });
    assert.equal(await collectPortraits([{ key: ana, text: "no es json" }], new Date()), 0);
    const after = await db.query.userTaste.findFirst({ where: eq(userTaste.userId, ana) });
    assert.deepEqual(after?.portrait, before?.portrait);
  });
});
