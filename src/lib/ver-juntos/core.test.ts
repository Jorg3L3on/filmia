import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DECK_SIZE, expiresAtOf, isExpired, roomPath, ROOM_TTL_HOURS, SAMPLE_CARDS } from "@/lib/ver-juntos/core";

describe("Ver juntos skeleton (FIL-IDEA23)", () => {
  it("links expire after 48 hours", () => {
    const start = new Date("2026-12-07T10:00:00Z");
    const end = expiresAtOf(start);
    assert.equal(end.getTime() - start.getTime(), ROOM_TTL_HOURS * 3_600_000);
    assert.equal(isExpired(end, start), false);
    assert.equal(isExpired(end, end), true);
  });
  it("names the room route and the deck size", () => {
    assert.equal(roomPath("abc"), "/ver-juntos/sala/abc");
    assert.equal(DECK_SIZE, 24);
    assert.ok(SAMPLE_CARDS.length > 0);
  });
});
