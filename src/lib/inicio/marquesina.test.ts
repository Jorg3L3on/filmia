import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { marquesinaLine, marquesinaOf, type MarquesinaCard } from "./marquesina";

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
