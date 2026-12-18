import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deckRedirectTarget, marquesinaLine, marquesinaOf, sinPlataformasLine, type MarquesinaCard } from "./marquesina";

const card = (id: string, extra: Partial<MarquesinaCard> = {}): MarquesinaCard => ({
  id,
  name: `Película ${id}`,
  posterPath: `/${id}.jpg`,
  platform: null,
  posterAmbient: null,
  ...extra,
});

describe("marquesinaOf", () => {
  it("is null when tonight has no film", () => {
    assert.equal(marquesinaOf([]), null);
    assert.equal(marquesinaOf([{ kind: "pieza", titles: [card("a")] }]), null);
  });

  it("opens with the first film of the first lens and counts each film once", () => {
    const result = marquesinaOf([
      { kind: "para-ti", titles: [card("a", { platform: "MAX" }), card("b")] },
      { kind: "genre", titles: [card("b"), card("c")] },
    ]);
    assert.equal(result?.count, 3);
    assert.deepEqual(
      result?.cards.map((item) => item.id),
      ["a", "b", "c"],
    );
    assert.match(result?.line ?? "", /^3 en tu mazo\. Abre con Película a, en /);
  });

  it("shows at most five posters and skips cards without one, except the opener", () => {
    const titles = [card("a", { posterPath: null }), card("b", { posterPath: null }), ...["c", "d", "e", "f", "g"].map((id) => card(id))];
    const result = marquesinaOf([{ kind: "para-ti", titles }]);
    assert.equal(result?.count, 7);
    assert.deepEqual(
      result?.cards.map((item) => item.id),
      ["a", "c", "d", "e", "f"],
    );
  });

  it("takes the opener's light only when it is a clean «r g b»", () => {
    assert.equal(marquesinaOf([{ kind: "para-ti", titles: [card("a", { posterAmbient: "200 98 155" })] }])?.ambient, "200 98 155");
    assert.equal(marquesinaOf([{ kind: "para-ti", titles: [card("a", { posterAmbient: "red; }" })] }])?.ambient, null);
  });
});

describe("marquesinaLine", () => {
  it("leaves the platform out when the film has none", () => {
    assert.equal(marquesinaLine(1, card("a", { name: "Roma" })), "1 en tu mazo. Abre con Roma.");
  });

  it("is empty without a film", () => {
    assert.equal(marquesinaLine(0, null), "");
  });
});

describe("marquesinaOf: what is not a film", () => {
  it("leaves the closing card and the door cards out of the posters and the count", () => {
    const result = marquesinaOf([
      { kind: "para-ti", titles: [{ ...card("puerta"), portal: {} }, card("a"), card("b"), { ...card("cierre"), closing: true }] },
    ]);
    assert.equal(result?.count, 2);
    assert.deepEqual(
      result?.cards.map((item) => item.id),
      ["a", "b"],
    );
  });
});

describe("deckRedirectTarget", () => {
  it("sends an old deck link to Qué ver with the same card and lens", () => {
    assert.equal(deckRedirectTarget({ lente: "para-ti", carta: "abc" }, "/que-ver"), "/que-ver?lente=para-ti&carta=abc");
    assert.equal(deckRedirectTarget({ animo: "reir", tengo: "90" }, "/que-ver"), "/que-ver?tengo=90&animo=reir");
  });

  it("keeps Inicio when the link carries nothing of the deck", () => {
    assert.equal(deckRedirectTarget({}, "/que-ver"), null);
    assert.equal(deckRedirectTarget({ desde: "push" }, "/que-ver"), null);
  });
});

describe("marquee without platforms (FIL-88)", () => {
  it("counts what is already saved, so the three of Bienvenida are not lost", () => {
    assert.equal(sinPlataformasLine(3), "Ya guardaste 3 títulos. Elige tus plataformas y Qué ver te dice cuál puedes ver hoy.");
    assert.equal(sinPlataformasLine(1), "Ya guardaste 1 título. Elige tus plataformas y Qué ver te dice cuál puedes ver hoy.");
  });

  it("explains the step when nothing is saved", () => {
    assert.match(sinPlataformasLine(0), /^Qué ver solo muestra lo incluido/);
  });
});
