import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { saveYearTop } from "@/app/actions/cine";
import { closeLocalPg } from "@/db/local-pg";
import { getUserYearTop } from "@/lib/cine-top-store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("FIL-I89 · Lo mejor del año sin límite de películas", () => {
  const seed = seeder("t-fil-i89");
  const year = 2024;
  let owner = "";
  const seen: string[] = [];
  let otherYear = "";
  let unseen = "";

  before(async () => {
    owner = await seed.user("Cinéfila");
    for (let index = 0; index < 15; index += 1) {
      const film = await seed.film({ name: `vista-${index}`, year });
      seen.push(await seed.title(owner, film.catalogId, { watchedAt: new Date("2024-06-01T12:00:00Z"), rating: 7 }));
    }
    const old = await seed.film({ name: "de-otro-año", year: 2019 });
    otherYear = await seed.title(owner, old.catalogId, { watchedAt: new Date("2024-06-01T12:00:00Z") });
    const pending = await seed.film({ name: "sin-ver", year });
    unseen = await seed.title(owner, pending.catalogId);
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("saves a list of 15 and reads it whole, in the order given", async () => {
    const order = [...seen].reverse();
    const saved = await runAsUser(owner, () => saveYearTop(year, order));
    assert.equal(saved.ok, true, JSON.stringify(saved));
    const top = await getUserYearTop(owner, year);
    assert.deepEqual(top?.titleIds, order);
    assert.equal(top?.films.length, 15);
  });

  it("saving again replaces the list, still in the new order", async () => {
    const order = [...seen.slice(5), ...seen.slice(0, 5)];
    const saved = await runAsUser(owner, () => saveYearTop(year, order));
    assert.equal(saved.ok, true);
    assert.deepEqual((await getUserYearTop(owner, year))?.titleIds, order);
  });

  it("keeps refusing repeated, other-year and unseen films", async () => {
    const repeated = await runAsUser(owner, () => saveYearTop(year, [...seen, seen[0]!]));
    assert.equal(repeated.ok, false);
    const wrongYear = await runAsUser(owner, () => saveYearTop(year, [...seen, otherYear]));
    assert.equal(wrongYear.ok, false);
    const notSeen = await runAsUser(owner, () => saveYearTop(year, [...seen, unseen]));
    assert.equal(notSeen.ok, false);
    assert.equal((await getUserYearTop(owner, year))?.titleIds.length, 15);
  });
});
