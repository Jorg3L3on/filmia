import "@/lib/test-support/node-async-local-storage";

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { catalog, db, verJuntosCards, verJuntosRooms, verJuntosVotes } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";
import { undoVote, voteCard } from "@/app/actions/ver-juntos";
import { closeRoom } from "@/lib/ver-juntos/close-store";
import { startGroupRound } from "@/lib/ver-juntos/group-round-store";
import { createGroupRoom, joinGroupRoom, loadGroupMember } from "@/lib/ver-juntos/group-store";
import { loadGroupResult } from "@/lib/ver-juntos/group-result-store";
import { createRoom, groupStateOf, joinRoom, loadOpenRooms } from "@/lib/ver-juntos/rooms-store";
import { rebuildDeckOnJoin } from "@/lib/ver-juntos/deck-store";
import { loadDeckFor } from "@/lib/ver-juntos/votes";

/** A platform only this suite uses, so other suites never draw its titles (see rooms-store.db.test.ts). */
const ONLY_HERE = "MUBI" as const;

describeWithDb("Ver juntos · no vote gets lost, for two or for a group (FIL-141)", () => {
  const seed = seeder("fil-141");
  const roomIds: string[] = [];
  let ana = "";
  let paco = "";
  let otra = "";

  before(async () => {
    ana = await seed.user("Ana", [ONLY_HERE]);
    paco = await seed.user("Paco", [ONLY_HERE]);
    otra = await seed.user("Otra", [ONLY_HERE]);
    for (let i = 0; i < 60; i += 1) {
      const film = await seed.film({ name: `fil-141 película ${i}`, platforms: [ONLY_HERE] });
      await db.update(catalog).set({ imdbVotes: 5_000_000 }).where(eq(catalog.id, film.catalogId));
    }
  });
  after(async () => {
    if (roomIds.length) await db.delete(verJuntosRooms).where(inArray(verJuntosRooms.id, roomIds));
    await seed.cleanup();
    await closeLocalPg();
  });

  const group = async () => {
    const room = await createGroupRoom(ana);
    roomIds.push(room.roomId);
    assert.equal((await joinGroupRoom(room.token, { userId: paco })).ok, true);
    return room.roomId;
  };
  const voterIn = async (roomId: string, userId: string) => {
    const member = await loadGroupMember(roomId, { userId, guestKey: null });
    assert.ok(member);
    return member.voter;
  };
  const answerAll = async (roomId: string, userId: string, yes: boolean) => {
    const deck = await loadDeckFor(roomId, await voterIn(roomId, userId));
    assert.ok(deck.cards.length > 0);
    for (const card of deck.cards) assert.deepEqual(await runAsUser(userId, () => voteCard(roomId, card.id, yes)), { ok: true });
  };

  it("in a group everyone swipes, sees the result and swipes a second round", async () => {
    const roomId = await group();
    await answerAll(roomId, ana, true);
    await answerAll(roomId, paco, true);
    const viewer = { userId: ana, guestKey: null };
    const first = await loadGroupResult(roomId, viewer);
    assert.equal(first.state, "resultado");

    assert.deepEqual(await startGroupRound(roomId, viewer, 1), { ok: true, started: true });
    const deck = await loadDeckFor(roomId, await voterIn(roomId, paco));
    assert.equal(deck.round, 2);
    assert.equal(deck.voted.length, 0);
    assert.deepEqual(await runAsUser(paco, () => voteCard(roomId, deck.cards[0].id, true)), { ok: true });
    assert.equal((await loadDeckFor(roomId, await voterIn(roomId, paco))).voted.length, 1);
  });

  it("someone outside the room cannot vote, nor take back a vote", async () => {
    const roomId = await group();
    const [card] = (await loadDeckFor(roomId, await voterIn(roomId, ana))).cards;
    assert.deepEqual(await runAsUser(otra, () => voteCard(roomId, card.id, true)), { ok: false, reason: "sala" });
    assert.deepEqual(await runAsUser(otra, () => undoVote(roomId, card.id)), { cardId: null });
  });

  it("a card of an earlier round is refused out loud, never saved where nobody reads it", async () => {
    const roomId = await group();
    const [old] = (await loadDeckFor(roomId, await voterIn(roomId, ana))).cards;
    await answerAll(roomId, ana, true);
    await answerAll(roomId, paco, true);
    await startGroupRound(roomId, { userId: ana, guestKey: null }, 1);
    assert.deepEqual(await runAsUser(ana, () => voteCard(roomId, old.id, false)), { ok: false, reason: "tarjeta" });
    assert.deepEqual(await runAsUser(ana, () => voteCard(roomId, "no-existe", false)), { ok: false, reason: "tarjeta" });
  });

  it("undo takes back the card on the screen and no other", async () => {
    const roomId = await group();
    const voter = await voterIn(roomId, ana);
    const [one, two] = (await loadDeckFor(roomId, voter)).cards;
    await runAsUser(ana, () => voteCard(roomId, one.id, true));
    await runAsUser(ana, () => voteCard(roomId, two.id, true));
    assert.deepEqual(await runAsUser(ana, () => undoVote(roomId, one.id)), { cardId: one.id });
    assert.deepEqual((await loadDeckFor(roomId, voter)).voted, [two.id]);
  });

  it("redoing the cards when the guest comes in never takes a card that has a vote", async () => {
    const room = await createRoom(ana);
    roomIds.push(room.roomId);
    const [first] = (await loadDeckFor(room.roomId, "host")).cards;
    // A yes in a room for two leaves a notice for later (`after`); here nobody runs it.
    const workStore = { afterContext: { after: () => undefined } };
    assert.deepEqual(await runAsUser(ana, () => voteCard(room.roomId, first.id, true), { workStore }), { ok: true });
    await joinRoom(room.token, { userId: paco });
    await rebuildDeckOnJoin(room.roomId);
    assert.deepEqual((await loadDeckFor(room.roomId, "host")).voted, [first.id]);
    const votes = await db.select().from(verJuntosVotes).innerJoin(verJuntosCards, eq(verJuntosCards.id, verJuntosVotes.cardId)).where(eq(verJuntosCards.roomId, room.roomId));
    assert.equal(votes.length, 1);
  });

  it("an answer given while the cards are redone goes to the same title, if it is still there", async () => {
    const room = await createRoom(ana);
    roomIds.push(room.roomId);
    const old = (await loadDeckFor(room.roomId, "host")).cards;
    await joinRoom(room.token, { userId: paco });
    const redone = (await loadDeckFor(room.roomId, "host")).cards;
    assert.equal(redone.some((card) => card.id === old[0].id), false, "the cards are other ones");
    const kept = old.find((card) => redone.some((now) => now.catalogId === card.catalogId));
    assert.ok(kept);
    assert.deepEqual(await runAsUser(ana, () => voteCard(room.roomId, kept.id, false, kept.catalogId)), { ok: true, moved: true });
    const { voted } = await loadDeckFor(room.roomId, "host");
    assert.deepEqual(voted, [redone.find((card) => card.catalogId === kept.catalogId)?.id]);
    assert.deepEqual(await runAsUser(ana, () => voteCard(room.roomId, old[1].id, false, "otro-titulo")), { ok: false, reason: "tarjeta" });
  });

  it("«Tus salas» lists the group for whoever opened it and whoever came in", async () => {
    const roomId = await group();
    for (const userId of [ana, paco]) {
      const mine = (await loadOpenRooms(userId)).find((room) => room.id === roomId);
      assert.equal(mine?.group, 2);
      assert.equal(mine?.state, "votando");
    }
    assert.equal((await loadOpenRooms(otra)).some((room) => room.id === roomId), false);
  });

  it("the state of a group depends on who is looking", () => {
    const face = (answered: number, me = false) => ({ answered, total: 24, me });
    assert.equal(groupStateOf([face(0, true)]), "esperando-invitado");
    assert.equal(groupStateOf([face(4, true), face(24), face(24)]), "votando");
    assert.equal(groupStateOf([face(24, true), face(4)]), "esperando-al-otro");
    assert.equal(groupStateOf([face(24, true), face(24), face(4)]), "resultado");
  });

  it("only whoever opened the room closes it, and then nobody votes or comes in", async () => {
    const room = await createRoom(ana);
    roomIds.push(room.roomId);
    const [card] = (await loadDeckFor(room.roomId, "host")).cards;
    assert.equal(await closeRoom(room.roomId, paco), false);
    assert.equal(await closeRoom(room.roomId, ana), true);
    assert.equal(await closeRoom(room.roomId, ana), false);
    assert.deepEqual(await runAsUser(ana, () => voteCard(room.roomId, card.id, true)), { ok: false, reason: "sala" });
    assert.equal((await joinRoom(room.token, { userId: paco })).ok, false);
    assert.equal((await loadOpenRooms(ana)).some((open) => open.id === room.roomId), false);
  });
});
