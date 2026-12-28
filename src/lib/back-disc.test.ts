import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { discGoesBack } from "./back-disc";

const entry = (href: string) => ({ href, label: href });

describe("The back disc returns to the same spot (FIL-151)", () => {
  const stack = [entry("/"), entry("/cine?anio=2024"), entry("/cine/proximamente")];

  it("goes back when the page before is the one it names", () => {
    assert.equal(discGoesBack({ stack, current: "/cine/proximamente", href: "/cine", historyLength: 3 }), true);
  });

  it("is a link when the user came from another page", () => {
    assert.equal(discGoesBack({ stack: [entry("/"), entry("/cine/cartelera")], current: "/cine/cartelera", href: "/cine", historyLength: 3 }), false);
  });

  it("is a link on a direct visit, and when the stack is not about this page", () => {
    assert.equal(discGoesBack({ stack: [entry("/cine/cartelera")], current: "/cine/cartelera", href: "/cine", historyLength: 1 }), false);
    assert.equal(discGoesBack({ stack, current: "/cine/proximamente", href: "/cine", historyLength: 1 }), false);
    assert.equal(discGoesBack({ stack, current: "/listas", href: "/cine", historyLength: 3 }), false);
  });
});
