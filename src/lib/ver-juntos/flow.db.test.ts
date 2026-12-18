import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { catalog, db, verJuntosRooms } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { seeder } from "@/lib/test-support/seed";
import { DECK_SIZE, NEXT_ROUND_SIZE, ROOM_TTL_HOURS, voterOf, type Voter } from "@/lib/ver-juntos/core";
import { isRoomMember, newGuestKey, readInvite, type Joiner } from "@/lib/ver-juntos/invite";
import { loadRoomResult, loadRoomStatus } from "@/lib/ver-juntos/match-store";
import { createRoom, joinRoom, loadOpenRooms, loadRoomLink, loadRoomProgress } from "@/lib/ver-juntos/rooms-store";
import { startNextRound } from "@/lib/ver-juntos/round-store";
import { castVote, loadDeckFor } from "@/lib/ver-juntos/votes";

const seed = seeder("fil-i83-5");

/**
 * A platform no other database suite uses: decks here hold only this suite's titles, and other
 * suites running at the same time never draw these (each suite deletes its titles when it ends,
 * which would take the cards away from a deck that borrowed them).
 */
const ONLY_HERE = "CURIOSITY" as const;

/**
 * FIL-I83-5 · the whole walk of a room for two, end to end on a local database: create the room,
 * the host goes in, the guest opens the link (with and without an account), both swipe, one waits
 * for the other, the result, another round; and the links that must not let anyone in.
 */
describeWithDb("Ver juntos · the full walk of two people (FIL-I83-5)", () => {
  const roomIds: string[] = [];
  let host = "";
  let guest = "";
  let stranger = "";

  const made = async (now = new Date()) => {
    const room = await createRoom(host, now);
    roomIds.push(room.roomId);
    return room;
  };

  /** Who the room says this person is, as the server actions resolve it. */
  const voterIn = async (roomId: string, who: Joiner): Promise<Voter | null> => {
    const [room] = await db.select().from(verJuntosRooms).where(eq(verJuntosRooms.id, roomId));
    return voterOf(room, { userId: who.userId ?? null, guestKey: who.guestKey ?? null });
  };

  /** Swipe every card left of this voter's deck: yes on the cards in `yesAt` positions, no on the rest. */
  const swipeAll = async (roomId: string, voter: Voter, yesAt: ReadonlySet<number>) => {
    const deck = await loadDeckFor(roomId, voter);
    for (const card of deck.cards.slice(deck.index ?? deck.cards.length)) {
      await castVote(card.id, voter, yesAt.has(card.position));
    }
    return deck.cards;
  };

  /** The walk from «Crear sala» to the second round, for a guest given by `guestOf`. */
  const walk = async (guestOf: () => Joiner) => {
    // Create the room: link kept, 24 cards ready, nobody else in.
    const room = await made();
    assert.equal(await loadRoomLink(room.roomId), room.path);
    assert.equal((await loadRoomStatus(room.roomId, "host"))?.state, "esperando-invitado");

    // The host goes in to swipe before anyone joins: the cards are there, and they vote a few.
    assert.equal(await voterIn(room.roomId, { userId: host }), "host");
    const hostDeck = await loadDeckFor(room.roomId, "host");
    assert.equal(hostDeck.cards.length, DECK_SIZE);
    await castVote(hostDeck.cards[0].id, "host", true);
    await castVote(hostDeck.cards[1].id, "host", false);

    // The guest opens the link: it is open until «Empezar» takes the one place.
    assert.equal((await readInvite(room.token)).state, "abierto");
    const who = guestOf();
    assert.deepEqual(await joinRoom(room.token, who), { ok: true, roomId: room.roomId });
    assert.equal(await voterIn(room.roomId, who), "guest");
    assert.equal((await readInvite(room.token)).state, "usado");

    // Same 24 cards in the same order for both; the host's two votes are kept.
    const guestDeck = await loadDeckFor(room.roomId, "guest");
    assert.deepEqual(guestDeck.cards.map((card) => card.id), hostDeck.cards.map((card) => card.id));
    assert.equal(guestDeck.index, 0);
    assert.equal((await loadDeckFor(room.roomId, "host")).index, 2);
    assert.deepEqual(await loadRoomProgress(room.roomId, "guest"), { total: DECK_SIZE, mine: 0, theirs: 2, joined: true });

    // Both swipe. The host finishes first and waits for the other; counts only, never answers.
    assert.equal((await loadRoomStatus(room.roomId, "host"))?.state, "votando");
    await swipeAll(room.roomId, "host", new Set([1, 3, 5]));
    assert.equal((await loadRoomStatus(room.roomId, "host"))?.state, "esperando-al-otro");
    assert.equal((await loadRoomStatus(room.roomId, "guest"))?.state, "votando");
    assert.deepEqual(await loadRoomProgress(room.roomId, "guest"), { total: DECK_SIZE, mine: 0, theirs: DECK_SIZE, joined: true });
    assert.equal((await startNextRound(room.roomId)).started, false, "no second round before the result");

    await swipeAll(room.roomId, "guest", new Set([1, 5, 7]));
    assert.equal((await loadRoomStatus(room.roomId, "host"))?.state, "resultado");
    assert.equal((await loadRoomStatus(room.roomId, "guest"))?.state, "resultado");

    // The result: the cards both said yes to (positions 1 and 5), never a single vote of the other.
    const result = await loadRoomResult(room.roomId);
    assert.ok(result);
    const byId = new Map(hostDeck.cards.map((card) => [card.id, card.position]));
    assert.deepEqual(result.matches.map((match) => byId.get(match.cardId)).sort((a, b) => a! - b!), [1, 5]);
    assert.equal(typeof result.compatibility, "number");

    // Another round: 20 new cards for both, nothing repeated, and the walk starts again.
    assert.deepEqual(await startNextRound(room.roomId), { started: true, round: 2 });
    const next = await loadDeckFor(room.roomId, "guest");
    assert.equal(next.cards.length, NEXT_ROUND_SIZE);
    const used = new Set(hostDeck.cards.map((card) => card.catalogId));
    assert.ok(next.cards.every((card) => !used.has(card.catalogId)));
    assert.deepEqual((await loadDeckFor(room.roomId, "host")).cards.map((card) => card.id), next.cards.map((card) => card.id));
    assert.equal((await loadRoomStatus(room.roomId, "host"))?.state, "votando");
    return room;
  };

  before(async () => {
    host = await seed.user("Normal", [ONLY_HERE]);
    guest = await seed.user("Pareja", [ONLY_HERE]);
    stranger = await seed.user("Otra", [ONLY_HERE]);
    // Enough titles on the suite's own platform for two rounds (24 + 20), first in the catalog scan.
    for (let i = 0; i < 60; i += 1) {
      const film = await seed.film({ name: `fil-i83-5 película ${i}`, platforms: [ONLY_HERE] });
      await db.update(catalog).set({ imdbVotes: 6_000_000 }).where(eq(catalog.id, film.catalogId));
    }
  });

  after(async () => {
    if (roomIds.length) await db.delete(verJuntosRooms).where(inArray(verJuntosRooms.id, roomIds));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("walks the whole room with a guest who has an account", async () => {
    const room = await walk(() => ({ userId: guest }));
    // The room shows in «Tus salas» of both people.
    assert.ok((await loadOpenRooms(host)).some((open) => open.id === room.roomId));
    assert.ok((await loadOpenRooms(guest)).some((open) => open.id === room.roomId));
  });

  it("walks the whole room with a guest who has no account", async () => {
    const guestKey = newGuestKey();
    const room = await walk(() => ({ guestKey }));
    // The guest without an account is known by their cookie key only; a new key is nobody.
    assert.equal(await voterIn(room.roomId, { guestKey }), "guest");
    assert.equal(await voterIn(room.roomId, { guestKey: newGuestKey() }), null);
  });

  it("a used link lets nobody else in, and the guest who used it is still in", async () => {
    const room = await made();
    const guestKey = newGuestKey();
    assert.equal((await joinRoom(room.token, { guestKey })).ok, true);
    assert.deepEqual(await joinRoom(room.token, { userId: stranger }), { ok: false, reason: "usado" });
    assert.deepEqual(await joinRoom(room.token, { guestKey: newGuestKey() }), { ok: false, reason: "usado" });
    const invite = await readInvite(room.token);
    assert.equal(invite.state, "usado");
    assert.equal(isRoomMember(invite.room!, { guestKey }), true);
    assert.equal(isRoomMember(invite.room!, { userId: stranger }), false);
    assert.equal(await voterIn(room.roomId, { userId: stranger }), null);
  });

  it("an expired link lets nobody in", async () => {
    const room = await made(new Date(Date.now() - (ROOM_TTL_HOURS + 1) * 3_600_000));
    assert.equal((await readInvite(room.token)).state, "caducado");
    assert.deepEqual(await joinRoom(room.token, { userId: guest }), { ok: false, reason: "caducado" });
    assert.deepEqual(await joinRoom(room.token, { guestKey: newGuestKey() }), { ok: false, reason: "caducado" });
    assert.equal((await loadOpenRooms(host)).some((open) => open.id === room.roomId), false);
  });

  it("opening your own link takes you back to your room and never spends it", async () => {
    const room = await made();
    const invite = await readInvite(room.token);
    assert.equal(isRoomMember(invite.room!, { userId: host }), true);
    assert.deepEqual(await joinRoom(room.token, { userId: host }), { ok: false, reason: "propio" });
    assert.equal((await readInvite(room.token)).state, "abierto");
    // The link still works for the guest afterwards.
    assert.deepEqual(await joinRoom(room.token, { userId: guest }), { ok: true, roomId: room.roomId });
    assert.equal(await voterIn(room.roomId, { userId: host }), "host");
    assert.equal(await voterIn(room.roomId, { userId: guest }), "guest");
  });

  it("an unknown link lets nobody in", async () => {
    assert.equal((await readInvite("fil-i83-5-no-existe")).state, "no-existe");
    assert.deepEqual(await joinRoom("fil-i83-5-no-existe", { userId: guest }), { ok: false, reason: "no-existe" });
  });
});
