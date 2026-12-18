import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { closeLocalPg } from "@/db/local-pg";
import {
  getRecentPeople,
  historyRoleLabel,
  onlyDirectors,
  PEOPLE_KEEP,
  recordOpenedPersonFor,
  removeOpenedPeopleFor,
  restoreOpenedPeopleFor,
  toRecentPerson,
} from "@/lib/history/people";
import type { RecentPerson } from "@/lib/history/types";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

const person = (id: number, role: RecentPerson["role"], label: string): RecentPerson => ({
  tmdbPersonId: id,
  name: `Persona ${id}`,
  profilePath: null,
  role,
  roleLabel: label,
  openedAt: new Date(Date.UTC(2026, 11, 1, 12, 0, id)).toISOString(),
});

describe("«Personas que viste» labels and filter (FIL-I81-3)", () => {
  it("names the role under the face", () => {
    assert.equal(historyRoleLabel("director"), "Dirección");
    assert.equal(historyRoleLabel("guion"), "Guion");
    assert.equal(historyRoleLabel("fotografia"), "Fotografía");
  });

  it("says Actriz or Actor from TMDB's gender, Reparto when it is unknown", () => {
    assert.equal(historyRoleLabel("reparto", 1), "Actriz");
    assert.equal(historyRoleLabel("reparto", 2), "Actor");
    assert.equal(historyRoleLabel("reparto", 0), "Reparto");
    assert.equal(historyRoleLabel("reparto"), "Reparto");
  });

  it("keeps only directors under the Director chip", () => {
    const people = [person(1, "director", "Dirección"), person(2, "reparto", "Actriz"), person(3, "guion", "Guion"), person(4, "director", "Dirección")];
    assert.deepEqual(onlyDirectors(people).map((p) => p.tmdbPersonId), [1, 4]);
  });

  it("falls back to the role's label and to Reparto for an unknown role", () => {
    const row = { userId: "u", tmdbPersonId: 7, name: "X", profilePath: null, role: "productor", roleLabel: null, openedAt: new Date("2026-12-01T00:00:00Z") };
    assert.equal(toRecentPerson(row).role, "reparto");
    assert.equal(toRecentPerson(row).roleLabel, "Reparto");
    assert.equal(toRecentPerson({ ...row, role: "director" }).roleLabel, "Dirección");
  });
});

describeWithDb("«Personas que viste» on the database (FIL-I81-3)", () => {
  const seed = seeder("t-fil-i81-3");
  let userId = "";

  before(async () => {
    userId = await seed.user("Historial");
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  const at = (minutes: number) => new Date(Date.UTC(2026, 11, 10, 12, minutes));

  it("notes each opened person with its role, newest first, once per person", async () => {
    await recordOpenedPersonFor(userId, { tmdbPersonId: 101, name: "Directora", profilePath: null, role: "director", roleLabel: "Dirección" }, at(1));
    await recordOpenedPersonFor(userId, { tmdbPersonId: 102, name: "Actor", profilePath: "/a.jpg", role: "reparto", roleLabel: "Actor" }, at(2));
    await recordOpenedPersonFor(userId, { tmdbPersonId: 101, name: "Directora", profilePath: null, role: "director", roleLabel: "Dirección" }, at(3));
    const people = await getRecentPeople(userId);
    assert.deepEqual(people.map((p) => [p.tmdbPersonId, p.roleLabel]), [[101, "Dirección"], [102, "Actor"]]);
  });

  it("shows at most 15 and keeps at most PEOPLE_KEEP", async () => {
    for (let i = 0; i < PEOPLE_KEEP + 5; i += 1) {
      await recordOpenedPersonFor(userId, { tmdbPersonId: 1000 + i, name: `P${i}`, profilePath: null, role: "reparto", roleLabel: "Reparto" }, at(10 + i));
    }
    assert.equal((await getRecentPeople(userId)).length, 15);
    const all = await removeOpenedPeopleFor(userId);
    assert.equal(all.length, PEOPLE_KEEP);
    await restoreOpenedPeopleFor(userId, all);
    assert.equal((await getRecentPeople(userId))[0].tmdbPersonId, 1000 + PEOPLE_KEEP + 4);
  });

  it("✕ removes one and Deshacer puts it back in its place", async () => {
    const before = await getRecentPeople(userId);
    const removed = await removeOpenedPeopleFor(userId, { ids: [before[1].tmdbPersonId] });
    assert.equal(removed.length, 1);
    assert.ok(!(await getRecentPeople(userId)).some((p) => p.tmdbPersonId === before[1].tmdbPersonId));
    await restoreOpenedPeopleFor(userId, removed);
    assert.deepEqual((await getRecentPeople(userId)).map((p) => p.tmdbPersonId), before.map((p) => p.tmdbPersonId));
  });

  it("Borrar under the Director chip removes only directors", async () => {
    await recordOpenedPersonFor(userId, { tmdbPersonId: 101, name: "Directora", profilePath: null, role: "director", roleLabel: "Dirección" }, at(500));
    const removed = await removeOpenedPeopleFor(userId, { role: "director" });
    assert.deepEqual(removed.map((p) => p.tmdbPersonId), [101]);
    assert.equal((await getRecentPeople(userId)).length, 15);
    await restoreOpenedPeopleFor(userId, removed);
    assert.equal((await getRecentPeople(userId))[0].tmdbPersonId, 101);
  });
});
