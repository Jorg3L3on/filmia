import "@/lib/test-support/node-async-local-storage";

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, eq } from "drizzle-orm";
import { db, listItems, lists, pickEvents, titles } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { WATCHLIST_SLUG } from "@/lib/lists";
import { loadTitles, loadWatchedBetween } from "@/lib/queries";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";
import { createId } from "@paralleldrive/cuid2";
import { TANDA_ANSWERED_KIND, TANDA_DEALT_KIND, TANDA_SIZE, epochLabel, epochsOfDay } from "@/lib/juegos/tanda/core";
import {
  answerTanda,
  dealNextTanda,
  openTanda,
  readTanda,
  tandaDaysPlayed,
  tandaTomorrowEpoch,
  undoLastTanda,
  type TandaSources,
} from "@/lib/juegos/tanda/store";
import type { TmdbDiscoverResult } from "@/lib/tmdb";

/** FIL-I50-3 · La tanda on the database (daily since FIL-I80), with TMDB stubbed by films the suite seeded. */
describeWithDb("La tanda store (FIL-I50-3)", () => {
  const seed = seeder("t-tanda");
  const now = new Date("2026-11-19T20:00:00Z");
  let userId = "";
  let pool: Array<{ catalogId: string; tmdbId: number; name: string }> = [];

  const result = (film: { tmdbId: number; name: string }, voteCount: number): TmdbDiscoverResult => ({
    tmdbId: film.tmdbId,
    name: film.name,
    originalName: film.name,
    year: 2005,
    posterPath: null,
    backdropPath: null,
    overview: null,
    kind: "MOVIE",
    voteAverage: 7.5,
    voteCount,
    popularity: 50,
    genreIds: [18],
  });

  const sources = (): TandaSources => ({
    discover: async (options = {}) =>
      (options.page ?? 1) === 1 ? pool.slice(0, 8).map((film, index) => result(film, 20_000 - index)) : pool.slice(8).map((film, index) => result(film, 9_000 - index)),
    related: async () => [],
  });

  const events = (kind: string) =>
    db.query.pickEvents.findMany({ where: and(eq(pickEvents.userId, userId), eq(pickEvents.kind, kind)) });
  const ownTitle = (catalogId: string) =>
    db.query.titles.findFirst({ where: and(eq(titles.userId, userId), eq(titles.catalogId, catalogId)) });
  const inWatchlist = async (catalogId: string) => {
    const watchlist = await db.query.lists.findFirst({ where: and(eq(lists.userId, userId), eq(lists.slug, WATCHLIST_SLUG)) });
    const item = await db.query.listItems.findFirst({
      where: and(eq(listItems.listId, watchlist!.id), eq(listItems.catalogId, catalogId)),
    });
    return Boolean(item);
  };

  before(async () => {
    userId = await seed.user("Cero");
    pool = [];
    for (let index = 0; index < 26; index += 1) {
      const film = await seed.film({ name: `Película ${index + 1}`, year: 2005 });
      pool.push({ ...film, name: `Película ${index + 1}` });
    }
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("an account with nothing watched gets five cards: with no seed for an afín, four popular and the sorpresa", async () => {
    const state = await openTanda(userId, now, sources());
    assert.equal(state.day, "2026-11-19");
    assert.equal(state.week, "2026-11-16");
    assert.equal(state.epoch, epochLabel(epochsOfDay("2026-11-19").main));
    assert.equal(state.cards.length, TANDA_SIZE);
    assert.equal(TANDA_SIZE, 5);
    assert.equal(new Set(state.cards.map((card) => card.catalogId)).size, 5);
    assert.deepEqual(
      state.cards.map((card) => card.slot),
      ["p", "p", "p", "c", "p"],
    );
    assert.ok(state.cards.every((card) => card.answer === null));
  });

  it("reopening the same day gives the same five, and the answers given", async () => {
    const first = await readTanda(userId, now);
    const answered = await answerTanda(userId, first.cards[0]!.catalogId, "no", now);
    assert.equal(answered.ok, true);
    // 23:00 in Mexico City, still the 19th.
    const again = await openTanda(userId, new Date("2026-11-20T05:00:00Z"), sources());
    assert.deepEqual(
      again.cards.map((card) => card.catalogId),
      first.cards.map((card) => card.catalogId),
    );
    assert.equal(again.cards[0]!.answer, "no");
    assert.equal((await events(TANDA_DEALT_KIND)).length, 5);
  });

  it("each answer writes what the scope says, and nothing dated in the diary", async () => {
    const { cards } = await readTanda(userId, now);
    const [skip, liked, meh, loved, want] = cards;
    assert.equal(await ownTitle(skip!.catalogId), undefined, "«No la vi» writes no title");

    const at = (ms: number) => new Date(now.getTime() + ms);
    const likedOutcome = await answerTanda(userId, liked!.catalogId, "liked", at(1));
    assert.equal(likedOutcome.ok, true);
    await answerTanda(userId, meh!.catalogId, "meh", at(2));
    await answerTanda(userId, loved!.catalogId, "loved", at(3));
    await answerTanda(userId, want!.catalogId, "want", at(4));

    const likedRow = (await ownTitle(liked!.catalogId))!;
    assert.ok(likedRow.watchedAt);
    assert.equal(likedRow.watchedUndated, true);
    assert.equal(likedRow.impliedRating, 8);
    assert.equal(likedRow.rating, null);
    assert.equal((await ownTitle(meh!.catalogId))!.impliedRating, 4);
    assert.equal((await ownTitle(loved!.catalogId))!.impliedRating, 10);

    const wantRow = (await ownTitle(want!.catalogId))!;
    assert.equal(wantRow.watchedAt, null);
    assert.equal(await inWatchlist(want!.catalogId), true);

    assert.deepEqual(await loadWatchedBetween(userId, new Date("2000-01-01T00:00:00Z")), []);
    assert.deepEqual(await loadTitles(userId, { onlyWatched: true, onlyDated: true }), []);
    assert.equal((await loadTitles(userId, { onlyWatched: true })).length, 3);
  });

  it("refuses a card not dealt today, and a second answer", async () => {
    const stranger = await seed.film({ name: "No repartida" });
    const refused = await answerTanda(userId, stranger.catalogId, "liked", now);
    assert.equal(refused.ok, false);
    const { cards } = await readTanda(userId, now);
    const twice = await answerTanda(userId, cards[1]!.catalogId, "meh", now);
    assert.equal(twice.ok, false);
  });

  it("Deshacer leaves the library and the events as they were before answering", async () => {
    const { cards } = await readTanda(userId, now);
    const want = cards[4]!;
    const loved = cards[3]!;
    const before = (await events(TANDA_ANSWERED_KIND)).length;

    const undoWant = await undoLastTanda(userId, now);
    assert.deepEqual(undoWant, { ok: true, catalogId: want.catalogId });
    assert.equal(await ownTitle(want.catalogId), undefined);
    assert.equal(await inWatchlist(want.catalogId), false);

    const undoLoved = await undoLastTanda(userId, now);
    assert.deepEqual(undoLoved, { ok: true, catalogId: loved.catalogId });
    assert.equal(await ownTitle(loved.catalogId), undefined);
    assert.equal((await events(TANDA_ANSWERED_KIND)).length, before - 2);

    const state = await readTanda(userId, now);
    assert.equal(state.cards[3]!.answer, null);
    assert.equal(state.cards[4]!.answer, null);
    // The card can be answered again.
    assert.equal((await answerTanda(userId, loved.catalogId, "liked", new Date(now.getTime() + 30_000))).ok, true);
  });

  it("a title the person already had is not deleted by Deshacer", async () => {
    const { cards } = await readTanda(userId, now);
    const target = cards[4]!;
    assert.equal(target.answer, null);
    await seed.title(userId, target.catalogId, { rating: 9, watchedAt: new Date("2026-10-01T12:00:00Z") });
    await answerTanda(userId, target.catalogId, "meh", new Date(now.getTime() + 60_000));
    const kept = (await ownTitle(target.catalogId))!;
    assert.equal(kept.watchedUndated, false, "a dated entry stays dated");
    assert.equal(kept.impliedRating, null, "stars of their own: no implied rating");
    await undoLastTanda(userId, now);
    assert.ok(await ownTitle(target.catalogId));
  });

  it("«Otra tanda» only once the five are answered, then five new ones of the next epoch (FIL-I50-7)", async () => {
    const first = await readTanda(userId, now);
    assert.equal((await dealNextTanda(userId, now, sources())).ok, false, "not before the five are answered");
    let tick = 120_000;
    for (const card of first.cards.filter((item) => !item.answer)) {
      tick += 1;
      await answerTanda(userId, card.catalogId, "no", new Date(now.getTime() + tick));
    }
    const next = await dealNextTanda(userId, now, sources());
    assert.ok(next.ok);
    assert.equal(next.state.round, 2);
    assert.equal(next.exhausted, false);
    assert.equal(next.state.cards.length, 5);
    assert.equal(next.state.epoch, epochLabel(epochsOfDay("2026-11-19", 2).main));
    assert.notEqual(next.state.epoch, first.epoch);
    const firstIds = new Set(first.cards.map((card) => card.catalogId));
    assert.ok(next.state.cards.every((card) => !firstIds.has(card.catalogId)), "nothing from round 1");
    const owned = await db.query.titles.findMany({ where: eq(titles.userId, userId), columns: { catalogId: true } });
    assert.ok(next.state.cards.every((card) => !owned.some((row) => row.catalogId === card.catalogId)), "nothing in the library");

    // Deshacer never reaches back into round 1.
    assert.deepEqual(await undoLastTanda(userId, now), { ok: false, error: "No hay nada que deshacer." });

    // Reopening halfway through round 2 gives round 2 with its answers.
    await answerTanda(userId, next.state.cards[0]!.catalogId, "liked", new Date(now.getTime() + 200_000));
    const reopened = await openTanda(userId, new Date("2026-11-20T03:00:00Z"), sources());
    assert.equal(reopened.day, "2026-11-19");
    assert.equal(reopened.round, 2);
    assert.equal(reopened.cards[0]!.answer, "liked");
    assert.deepEqual(
      reopened.cards.map((card) => card.catalogId),
      next.state.cards.map((card) => card.catalogId),
    );
  });

  it("says so when nothing is left to deal", async () => {
    const round = await readTanda(userId, now);
    let tick = 300_000;
    for (const card of round.cards.filter((item) => !item.answer)) {
      tick += 1;
      await answerTanda(userId, card.catalogId, "no", new Date(now.getTime() + tick));
    }
    const empty = await dealNextTanda(userId, now, { discover: async () => [], related: async () => [] });
    assert.ok(empty.ok);
    assert.equal(empty.exhausted, true);
    assert.equal(empty.state.round, 2);
  });

  it("the next day deals five different ones, even with yesterday's left halfway (FIL-I80)", async () => {
    const dayTwo = new Date("2026-11-20T20:00:00Z");
    const userTwo = await seed.user("Dos");
    const yesterday = await openTanda(userTwo, now, sources());
    assert.equal(yesterday.cards.length, 5);
    await answerTanda(userTwo, yesterday.cards[0]!.catalogId, "liked", now);
    await answerTanda(userTwo, yesterday.cards[1]!.catalogId, "no", new Date(now.getTime() + 1));

    // Before opening, today has nothing: yesterday's three unanswered cards do not carry over.
    assert.deepEqual((await readTanda(userTwo, dayTwo)).cards, []);
    // Yesterday's «me gustó» is a seed now: today brings three popular, one afín and one sorpresa.
    const withAfin: TandaSources = { ...sources(), related: async () => [result(pool[25]!, 5_000)] };
    const today = await openTanda(userTwo, dayTwo, withAfin);
    assert.deepEqual(
      today.cards.map((card) => card.slot),
      ["p", "a", "p", "c", "p"],
    );
    assert.equal(today.cards[1]!.catalogId, pool[25]!.catalogId);
    assert.equal(today.day, "2026-11-20");
    assert.equal(today.round, 1);
    assert.equal(today.cards.length, 5);
    assert.ok(today.cards.every((card) => card.answer === null), "a clean start");
    const yesterdayIds = new Set(yesterday.cards.map((card) => card.catalogId));
    assert.ok(today.cards.every((card) => !yesterdayIds.has(card.catalogId)), "none of yesterday's five");
    // The epoch moves with the day.
    assert.notEqual(today.epoch, yesterday.epoch);
    assert.equal(today.epoch, epochLabel(epochsOfDay("2026-11-20").main));

    // Yesterday's cards cannot be answered today, nor undone from today.
    const late = await answerTanda(userTwo, yesterday.cards[2]!.catalogId, "liked", dayTwo);
    assert.deepEqual(late, { ok: false, error: "Esa carta no es de hoy." });
    assert.deepEqual(await undoLastTanda(userTwo, dayTwo), { ok: false, error: "No hay nada que deshacer." });

    // The days played this week, for the Corte (FIL-I80-2), and tomorrow's epoch.
    await answerTanda(userTwo, today.cards[0]!.catalogId, "meh", dayTwo);
    assert.deepEqual(await tandaDaysPlayed(userTwo, dayTwo), ["2026-11-19", "2026-11-20"]);
    assert.deepEqual(await tandaDaysPlayed(userTwo, new Date("2026-11-24T20:00:00Z")), [], "a new week starts empty");
    assert.equal(tandaTomorrowEpoch(dayTwo), epochLabel(epochsOfDay("2026-11-21").main));
  });

  it("a weekly tanda stored before the daily one stays readable and never mixes into a Monday", async () => {
    const userOld = await seed.user("Semanal");
    const monday = new Date("2026-11-23T20:00:00Z");
    const [legacyDealt, legacyAnswered] = [pool[0]!, pool[1]!];
    // The old shapes: `<monday>|<slot>` and `<monday>|<answer>|<new|old>`, the same Monday.
    await db.insert(pickEvents).values([
      { id: createId(), userId: userOld, titleId: null, catalogId: legacyDealt.catalogId, kind: TANDA_DEALT_KIND, lens: "2026-11-23|p", createdAt: monday },
      { id: createId(), userId: userOld, titleId: null, catalogId: legacyAnswered.catalogId, kind: TANDA_DEALT_KIND, lens: "2026-11-23|a", createdAt: monday },
      { id: createId(), userId: userOld, titleId: null, catalogId: legacyAnswered.catalogId, kind: TANDA_ANSWERED_KIND, lens: "2026-11-23|no|old", createdAt: monday },
    ]);
    // Reading the Monday's daily tanda ignores them: nothing dealt yet today.
    assert.deepEqual((await readTanda(userOld, monday)).cards, []);
    const today = await openTanda(userOld, monday, sources());
    assert.equal(today.cards.length, 5);
    const legacyIds = new Set([legacyDealt.catalogId, legacyAnswered.catalogId]);
    assert.ok(today.cards.every((card) => !legacyIds.has(card.catalogId)), "an old card is never dealt again");
    assert.deepEqual(await tandaDaysPlayed(userOld, monday), [], "an old weekly answer is no day played");
  });
});
