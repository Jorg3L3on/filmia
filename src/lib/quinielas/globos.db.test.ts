import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq } from "drizzle-orm";
import { db, quinielaCeremonies } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { seeder } from "@/lib/test-support/seed";
import { registerCeremonyForTests } from "@/lib/quinielas/ceremonies";
import { createGroup, getGroupForMember, groupBallots, joinGroup } from "@/lib/quinielas/groups";
import { castVote, getVotes, setClosesAt } from "@/lib/quinielas/store";

process.env.AUTH_SECRET ||= "test-only-quiniela-globos-secret";

// The 2027 Golden Globes under an id of their own: suites run in parallel and never share rows.
const CEREMONY = "globos-2127";
const ceremony = registerCeremonyForTests(CEREMONY, "globos-2027");
const seed = seeder("qglobos");
const open = new Date("2127-01-01T12:00:00Z");
const shut = new Date("2127-01-10T23:00:00Z");

const tvCategories = ceremony.categories.filter((c) => c.nominees.every((n) => n.work.kind === "tv"));
const movieCategories = ceremony.categories.filter((c) => c.nominees.every((n) => n.work.kind === "movie"));
const pick = (categoryIndex: number, nomineeIndex: number, list = ceremony.categories) => {
  const category = list[categoryIndex]!;
  return { categoryId: category.id, nomineeId: category.nominees[nomineeIndex]!.id };
};

describeWithDb("Globos de Oro 2027 ballot and group (FIL-I69-4)", () => {
  let normal = "";
  let pareja = "";
  let groupId = "";
  let token = "";

  before(async () => {
    normal = await seed.user("Normal");
    pareja = await seed.user("Pareja");
    await setClosesAt(CEREMONY, shut);
  });

  after(async () => {
    await db.delete(quinielaCeremonies).where(eq(quinielaCeremonies.ceremonyId, CEREMONY));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("the file has the 28 categories, with television ones", () => {
    assert.equal(ceremony.categories.length, 28);
    assert.ok(tvCategories.length > 0, "hay categorías de televisión");
    assert.ok(movieCategories.length > 0, "hay categorías de cine");
  });

  it("fills, saves and changes a ballot while it is open, in film and television", async () => {
    const tv = pick(0, 0, tvCategories);
    const film = pick(0, 0, movieCategories);
    for (const vote of [tv, film]) {
      assert.deepEqual(await castVote({ userId: normal, ceremonyId: CEREMONY, ...vote, now: open }), {
        ok: true,
        nomineeId: vote.nomineeId,
      });
    }
    const changed = pick(0, 1, tvCategories);
    assert.deepEqual(await castVote({ userId: normal, ceremonyId: CEREMONY, ...changed, now: open }), {
      ok: true,
      nomineeId: changed.nomineeId,
    });
    assert.deepEqual(await getVotes(normal, CEREMONY), {
      [changed.categoryId]: changed.nomineeId,
      [film.categoryId]: film.nomineeId,
    });
  });

  it("a group mate sees how each member voted, television included, while still open", async () => {
    ({ id: groupId, token } = await createGroup({ ownerId: normal, ceremonyId: CEREMONY, name: "Globos" }));
    assert.deepEqual(await joinGroup(token, pareja), { ok: true, groupId });
    const tv = pick(1, 2, tvCategories);
    await castVote({ userId: pareja, ceremonyId: CEREMONY, ...tv, now: open });

    const group = await getGroupForMember(groupId, pareja);
    assert.ok(group);
    const { members, ballots } = await groupBallots(group, pareja);
    assert.deepEqual(members.map((m) => m.isYou), [true, false]);
    assert.equal(ballots[0]![tv.categoryId], tv.nomineeId);
    const normalTv = pick(0, 1, tvCategories);
    assert.equal(ballots[1]![normalTv.categoryId], normalTv.nomineeId);
    assert.equal(Object.keys(ballots[1]!).length, 2);
  });

  it("a stranger is not a member and the ballot closes for everyone", async () => {
    const eva = await seed.user("Eva");
    assert.equal(await getGroupForMember(groupId, eva), null);
    const late = pick(2, 0, tvCategories);
    assert.deepEqual(await castVote({ userId: normal, ceremonyId: CEREMONY, ...late, now: shut }), {
      ok: false,
      reason: "cerrada",
    });
  });
});
