import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DECK_SIZE, firstUnvotedIndex, swipeVerdict, voterOf, expiresAtOf, isExpired, roomScreenPath, ROOM_STATE_LABEL, SAMPLE_OPEN_ROOMS, ROOM_TTL_HOURS, SAMPLE_CARDS, SCREENS } from "@/lib/ver-juntos/core";

describe("Ver juntos skeleton (FIL-I68)", () => {
  it("links expire after 48 hours", () => {
    const start = new Date("2026-12-07T10:00:00Z");
    const end = expiresAtOf(start);
    assert.equal(end.getTime() - start.getTime(), ROOM_TTL_HOURS * 3_600_000);
    assert.equal(isExpired(end, start), false);
    assert.equal(isExpired(end, end), true);
  });
  it("names the room route and the deck size", () => {
    assert.equal(roomScreenPath("abc"), "/ver-juntos/sala/abc");
    for (const room of SAMPLE_OPEN_ROOMS) assert.ok(ROOM_STATE_LABEL[room.state] && room.id.startsWith("fil-idea46"));
    assert.equal(DECK_SIZE, 24);
    assert.ok(SAMPLE_CARDS.length > 0);
  });
  it("derives sample ids from the ticket key so steps never collide", () => {
    for (const card of SAMPLE_CARDS) assert.ok(card.id.startsWith("fil-i68-1-"));
  });
  it("lists the four screens under /ver-juntos", () => {
    assert.deepEqual(SCREENS.map((s) => s.key), ["crear", "deslizar", "espera", "resultado"]);
    for (const s of SCREENS) assert.ok(s.path.startsWith("/ver-juntos"));
  });
  it("resumes at the first card not voted yet", () => {
    assert.equal(firstUnvotedIndex(["a", "b", "c"], new Set(["a", "b"])), 2);
    assert.equal(firstUnvotedIndex(["a", "b"], new Set(["a", "b"])), null);
    assert.equal(firstUnvotedIndex(["a", "b"], new Set()), 0);
  });
  it("turns a drag into yes, no or nothing", () => {
    assert.equal(swipeVerdict(120, 300), true);
    assert.equal(swipeVerdict(-120, 300), false);
    assert.equal(swipeVerdict(40, 300), null);
    assert.equal(swipeVerdict(40, 300, 1.2), true);
    assert.equal(swipeVerdict(500, 0), null);
  });
  it("knows who is host and who is guest", () => {
    const room = { hostUserId: "h", guestUserId: "g", guestKey: "k" };
    assert.equal(voterOf(room, { userId: "h", guestKey: null }), "host");
    assert.equal(voterOf(room, { userId: "g", guestKey: null }), "guest");
    assert.equal(voterOf(room, { userId: null, guestKey: "k" }), "guest");
    assert.equal(voterOf(room, { userId: "x", guestKey: "z" }), null);
  });
});
