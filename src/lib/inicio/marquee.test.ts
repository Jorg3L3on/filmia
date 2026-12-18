import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InicioEmpty } from "@/components/inicio/InicioMarqueeView";
import { buildMarquee, deckRedirectTarget, marqueeEyebrow, marqueeLine } from "./marquee";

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

describe("old deck links", () => {
  it("send «/?lente=…&carta=…» to the same card on Qué ver", () => {
    assert.equal(
      deckRedirectTarget({ lente: "terror", carta: "t7", animo: ["risa"] }, "/que-ver"),
      "/que-ver?lente=terror&carta=t7&animo=risa",
    );
  });

  it("leave a plain «/» alone", () => {
    assert.equal(deckRedirectTarget({}, "/que-ver"), null);
    assert.equal(deckRedirectTarget({ utm_source: "x" }, "/que-ver"), null);
  });
});

describe("empty deck on Inicio", () => {
  it("says «Tu mazo está vacío» with «Buscar un título»", () => {
    const html = renderToStaticMarkup(
      createElement(InicioEmpty, { title: "Tu mazo está vacío", description: "Nada.", href: "/buscar", label: "Buscar un título" }),
    );
    assert.match(html, /Tu mazo está vacío/);
    assert.match(html, /href="\/buscar"[^>]*>Buscar un título</);
  });
});
