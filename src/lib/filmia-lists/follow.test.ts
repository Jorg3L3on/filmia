import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { db, filmiaListFollows, filmiaListItems, filmiaLists } from "@/db";
import {
  filterFilmiaLists,
  followFilmiaList,
  getFilmiaFollows,
  isFollowingFilmiaList,
  markFilmiaListSeen,
  newTitlesLabel,
  orderFollowedFirst,
  parseFilmiaListFilter,
  unfollowFilmiaList,
} from "@/lib/filmia-lists/follow";
import { upsertFilmiaList } from "@/lib/filmia-lists/store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

describe("Listas de Filmia · seguir (pure)", () => {
  const lists = [
    { id: "a", source: "DIJO" as const },
    { id: "b", source: "SELECCION" as const },
    { id: "c", source: "DIJO" as const },
  ];

  it("puts the followed lists first, the newest follow on top, the rest in order", () => {
    const follows = new Map([
      ["c", { followedAt: new Date("2026-12-01"), newCount: 0 }],
      ["b", { followedAt: new Date("2026-12-02"), newCount: 2 }],
    ]);
    assert.deepEqual(orderFollowedFirst(lists, follows).map((list) => list.id), ["b", "c", "a"]);
    assert.deepEqual(orderFollowedFirst(lists, new Map()).map((list) => list.id), ["a", "b", "c"]);
  });

  it("filters by «Lo dijo alguien» and «Selección de Filmia»", () => {
    assert.deepEqual(filterFilmiaLists(lists, "dijo").map((list) => list.id), ["a", "c"]);
    assert.deepEqual(filterFilmiaLists(lists, "seleccion").map((list) => list.id), ["b"]);
    assert.equal(filterFilmiaLists(lists, "todas").length, 3);
    assert.equal(parseFilmiaListFilter("seleccion"), "seleccion");
    assert.equal(parseFilmiaListFilter("otra"), "todas");
    assert.equal(parseFilmiaListFilter(undefined), "todas");
  });

  it("says how many titles are new", () => {
    assert.equal(newTitlesLabel(1), "1 título nuevo");
    assert.equal(newTitlesLabel(3), "3 títulos nuevos");
  });
});

const TAG = "fil-i82-3";

describeWithDb("Listas de Filmia · seguir", () => {
  const seed = seeder(TAG);
  const listId = `${TAG}-lista`;
  let userId = "";
  let films: string[] = [];

  before(async () => {
    userId = await seed.user("Sigue");
    for (const name of ["Uno", "Dos", "Tres"]) films.push((await seed.film({ name })).catalogId);
    await upsertFilmiaList({
      id: listId,
      slug: listId,
      name: "Lista para seguir",
      source: "SELECCION",
      publishedAt: new Date(),
      catalogIds: films.slice(0, 2),
    });
  });

  after(async () => {
    await db.delete(filmiaLists).where(eq(filmiaLists.id, listId));
    await seed.cleanup();
    films = [];
  });

  it("follows and unfollows a list", async () => {
    assert.equal(await isFollowingFilmiaList(userId, listId), false);
    await followFilmiaList(userId, listId);
    await followFilmiaList(userId, listId);
    assert.equal(await isFollowingFilmiaList(userId, listId), true);
    await unfollowFilmiaList(userId, listId);
    assert.equal(await isFollowingFilmiaList(userId, listId), false);
  });

  it("counts titles added after the last visit, and none once seen", async () => {
    await followFilmiaList(userId, listId);
    await db
      .update(filmiaListItems)
      .set({ addedAt: new Date(Date.now() - 120_000) })
      .where(eq(filmiaListItems.listId, listId));
    await db
      .update(filmiaListFollows)
      .set({ seenAt: new Date(Date.now() - 60_000) })
      .where(and(eq(filmiaListFollows.userId, userId), eq(filmiaListFollows.listId, listId)));
    assert.equal((await getFilmiaFollows(userId)).get(listId)?.newCount, 0);

    await db.insert(filmiaListItems).values({ listId, catalogId: films[2]!, position: 2 });
    const follows = await getFilmiaFollows(userId, [listId]);
    assert.equal(follows.get(listId)?.newCount, 1);

    await markFilmiaListSeen(userId, listId);
    assert.equal((await getFilmiaFollows(userId)).get(listId)?.newCount, 0);
    assert.equal((await getFilmiaFollows(userId, [])).size, 0);
    await db.delete(filmiaListFollows).where(inArray(filmiaListFollows.listId, [listId]));
  });
});
