import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deckShowsStub } from "@/components/coverflow/deck-stub";

describe("DeckCard stub", () => {
  it("shows the stub on a full unseen card", () => {
    assert.equal(deckShowsStub(false, false), true);
    assert.equal(deckShowsStub(false, undefined), true);
    assert.equal(deckShowsStub(true, false), false);
    assert.equal(deckShowsStub(false, true), false);
  });
});
