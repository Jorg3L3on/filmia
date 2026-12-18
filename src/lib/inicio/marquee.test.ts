import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildMarquee, marqueeEyebrow, marqueeLine } from "./marquee";

const card = (id: string, extra: Record<string, unknown> = {}) =>
  ({ id, name: `Peli ${id}`, posterPath: `/${id}.jpg`, platform: null, flatrateProviders: [], posterAmbient: null, ...extra }) as never;

const decks = (titles: unknown[]) => ({ lenses: [{ slug: "para-ti", name: "Para ti", kind: "para-ti", titles }] }) as never;

describe("inicio marquee", () => {
  it("shows at most three posters, the first one in the middle, and counts the whole deck", () => {
    const marquee = buildMarquee(decks([card("a"), card("b"), card("c"), card("d")]));
    assert.deepEqual(marquee?.posters.map((poster) => poster.id), ["a", "b", "c"]);
    assert.equal(marquee?.count, 4);
  });

  it("is null for an empty deck and skips doors and the closing card", () => {
    assert.equal(buildMarquee({ lenses: [] } as never), null);
    assert.equal(buildMarquee(decks([card("x", { closing: true }), card("y", { portal: {} })])), null);
  });

  it("takes the glow from the middle poster's ambient colour", () => {
    assert.equal(buildMarquee(decks([card("a", { posterAmbient: "10 20 30" })]))?.glow, "10 20 30");
    assert.equal(buildMarquee(decks([card("a", { posterAmbient: "nope" })]))?.glow, null);
  });

  it("names the first title and its platform on one line", () => {
    assert.equal(
      marqueeLine([card("a", { name: "Dune", platform: "NETFLIX" }), card("b")]),
      "2 en tu mazo. Abre con Dune, en Netflix.",
    );
    assert.equal(marqueeLine([card("a", { name: "Dune" })]), "1 en tu mazo. Abre con Dune.");
  });

  it("says «Para esta noche» by day and the bedtime at night", () => {
    const nightEnds = { weekday: "23:30", weekend: "01:00" };
    assert.equal(marqueeEyebrow(null, nightEnds), "Para esta noche");
    assert.equal(marqueeEyebrow(new Date(2026, 11, 16, 14, 0), nightEnds), "Para esta noche");
    assert.equal(marqueeEyebrow(new Date(2026, 11, 16, 21, 0), nightEnds), "Esta noche · hasta las 23:30");
  });
});
