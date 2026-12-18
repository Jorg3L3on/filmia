import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DECK_SIZE } from "@/lib/ver-juntos/core";
import { deckNotice, MIN_CARDS, PREPARING_MS, voteFailureNotice } from "./notices";

const now = new Date("2026-12-18T05:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);

describe("Ver juntos notices (FIL-I83-4)", () => {
  it("a new room with no cards yet says the cards are being prepared", () => {
    const notice = deckNotice({ cards: 0, createdAt: ago(5_000), now });
    assert.equal(notice?.kind, "preparando");
    assert.match(notice!.title, new RegExp(`Preparando ${DECK_SIZE} tarjetas`));
  });

  it("a room that stayed without cards says there are not enough titles and what to do", () => {
    const notice = deckNotice({ cards: 0, createdAt: ago(PREPARING_MS + 1), now });
    assert.equal(notice?.kind, "sin-titulos");
    assert.match(notice!.body, /Quiero ver/);
  });

  it("a short deck warns that there are few titles but still lets you swipe", () => {
    const notice = deckNotice({ cards: MIN_CARDS - 1, createdAt: ago(PREPARING_MS + 1), now });
    assert.equal(notice?.kind, "pocos-titulos");
    assert.match(notice!.title, new RegExp(`${MIN_CARDS - 1} tarjetas`));
  });

  it("a full deck shows no notice", () => {
    assert.equal(deckNotice({ cards: DECK_SIZE, createdAt: ago(PREPARING_MS + 1), now }), null);
  });

  it("a failed vote while offline tells you to check the connection", () => {
    const notice = voteFailureNotice({ online: false, threw: true });
    assert.equal(notice.kind, "sin-conexion");
    assert.match(notice.body, /conexión/);
    assert.match(notice.body, /guardad/);
  });

  it("a failed vote online asks you to try again or reopen the link", () => {
    const notice = voteFailureNotice({ online: true, threw: false });
    assert.equal(notice.kind, "no-guardado");
    assert.match(notice.body, /enlace/);
  });
});
