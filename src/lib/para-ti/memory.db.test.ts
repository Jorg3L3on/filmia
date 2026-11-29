import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { dismissParaTiWithWhy, recordParaTiMemory, undoDismissParaTiWithWhy, type DismissWhyInput } from "@/app/actions/para-ti";
import { catalog, db, paraTiPool, pickEvents, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { forgetUserAffinity } from "@/lib/affinity-store";
import { loadUserTaste } from "@/lib/gusto/store";
import { pruneGusto } from "@/lib/gusto/prune";
import { DEFAULT_FILTERS } from "@/lib/para-ti/rank";
import { forgetParaTiCaches, loadAntojoTitles } from "@/lib/para-ti/store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("«No me interesa» with a why, and the mazo's memory (FIL-I64-6)", () => {
  const seed = seeder("t-memoria");
  let ana = "";
  const films: Array<{ catalogId: string; tmdbId: number }> = [];
  const DAY = 24 * 60 * 60 * 1000;

  before(async () => {
    ana = await seed.user("Ana", ["NETFLIX"]);
    for (let index = 0; index < 8; index += 1) {
      films.push(await seed.film({ name: `memoria-${index}`, genres: ["Comedia"], platforms: ["NETFLIX"] }));
    }
    await db.insert(paraTiPool).values(
      films.flatMap(({ catalogId }, rank) =>
        ["reir", "joya"].map((antojo) => ({ antojo, kind: "MOVIE" as const, catalogId, rank, voteAverage: 7, voteCount: 900 })),
      ),
    );
    forgetParaTiCaches();
  });

  after(async () => {
    await db.delete(paraTiPool).where(inArray(paraTiPool.catalogId, films.map((film) => film.catalogId)));
    await seed.cleanup();
    await closeLocalPg();
  });

  const shown = async (antojo: "reir" | "joya" = "reir", now = new Date()) => {
    forgetUserAffinity(ana);
    return new Set((await loadAntojoTitles(ana, antojo, DEFAULT_FILTERS, now)).titles.map((title) => title.catalogId));
  };
  const input = (index: number, why: DismissWhyInput["why"], extra: Partial<DismissWhyInput> = {}): DismissWhyInput => ({
    catalogId: films[index]!.catalogId,
    why,
    antojo: "reir",
    vein: "parodia",
    ...extra,
  });

  it("«Ya la vi» marks it watched with no date; Deshacer removes the Title it created", async () => {
    const film = films[0]!;
    const result = await runAsUser(ana, () =>
      dismissParaTiWithWhy(input(0, "seen", { film: { tmdbId: film.tmdbId, kind: "MOVIE", name: "memoria-0", year: 2020, posterPath: null } })),
    );
    assert.ok(result.ok && result.titleId);
    const row = await db.query.titles.findFirst({ where: eq(titles.id, result.titleId) });
    assert.ok(row?.watchedAt && row.watchedUndated);
    assert.equal((await shown()).has(film.catalogId), false);
    assert.deepEqual(await runAsUser(ana, () => undoDismissParaTiWithWhy({ ...input(0, "seen"), titleId: result.titleId, created: result.created })), { ok: true });
    assert.equal(await db.query.titles.findFirst({ where: eq(titles.id, result.titleId) }), undefined);
    assert.ok((await shown()).has(film.catalogId));
  });

  it("«No veo …» adds a confirmed never-list entry; Deshacer takes it out", async () => {
    await db.update(catalog).set({ originalLanguage: "ko" }).where(eq(catalog.id, films[1]!.catalogId));
    assert.deepEqual(await runAsUser(ana, () => dismissParaTiWithWhy(input(1, "never", { never: { type: "lang", value: "ko" } }))), { ok: true });
    assert.equal((await loadUserTaste(ana)).neverList.find((entry) => entry.value === "ko")?.state, "confirmed");
    assert.equal((await shown()).has(films[1]!.catalogId), false);
    await runAsUser(ana, () => undoDismissParaTiWithWhy(input(1, "never", { never: { type: "lang", value: "ko" } })));
    assert.equal((await loadUserTaste(ana)).neverList.length, 0);
    assert.ok((await shown()).has(films[1]!.catalogId));
  });

  it("«No este tipo» is a dismissal tagged with the vein; «Hoy no» hides it 14 days, with no taste effect", async () => {
    await runAsUser(ana, () => dismissParaTiWithWhy(input(2, "type")));
    const tagged = await db.query.pickEvents.findFirst({
      where: and(eq(pickEvents.userId, ana), eq(pickEvents.catalogId, films[2]!.catalogId), eq(pickEvents.kind, "less_like")),
    });
    assert.equal(tagged?.lens, "para-ti:reir:parodia");

    await runAsUser(ana, () => dismissParaTiWithWhy(input(3, "today")));
    const now = new Date();
    assert.equal((await shown("reir", now)).has(films[3]!.catalogId), false);
    assert.equal((await shown("joya", now)).has(films[3]!.catalogId), false, "«Hoy no» hides it everywhere in Para ti");
    assert.ok((await shown("reir", new Date(now.getTime() + 15 * DAY))).has(films[3]!.catalogId), "back after two weeks");
    assert.deepEqual(await runAsUser(ana, () => undoDismissParaTiWithWhy(input(3, "today"))), { ok: true });
    assert.ok((await shown()).has(films[3]!.catalogId));
  });

  it("a card centred and passed does not return in the same antojo the next day; it does elsewhere and later", async () => {
    assert.deepEqual(await runAsUser(ana, () => recordParaTiMemory([{ catalogId: films[4]!.catalogId, kind: "passed", antojo: "reir", vein: null }])), { ok: true });
    const tomorrow = new Date(Date.now() + DAY);
    assert.equal((await shown("reir", tomorrow)).has(films[4]!.catalogId), false);
    assert.ok((await shown("joya", tomorrow)).has(films[4]!.catalogId));
    assert.ok((await shown("reir", new Date(Date.now() + 22 * DAY))).has(films[4]!.catalogId));
  });

  it("refuses bad memory batches and prunes «dealt» older than 60 days", async () => {
    assert.equal((await runAsUser(ana, () => recordParaTiMemory(Array.from({ length: 41 }, () => ({ catalogId: films[5]!.catalogId, kind: "dealt" as const, antojo: "reir" }))))).ok, false);
    await runAsUser(ana, () =>
      recordParaTiMemory([
        { catalogId: films[5]!.catalogId, kind: "dealt", antojo: "reir" },
        { catalogId: films[6]!.catalogId, kind: "dealt", antojo: "reir" },
      ]),
    );
    await db
      .update(pickEvents)
      .set({ createdAt: new Date(Date.now() - 61 * DAY) })
      .where(and(eq(pickEvents.userId, ana), eq(pickEvents.catalogId, films[5]!.catalogId), eq(pickEvents.kind, "dealt")));
    await pruneGusto(new Date());
    const left = await db.select({ catalogId: pickEvents.catalogId }).from(pickEvents).where(and(eq(pickEvents.userId, ana), eq(pickEvents.kind, "dealt")));
    assert.deepEqual(left.map((row) => row.catalogId), [films[6]!.catalogId]);
  });
});
