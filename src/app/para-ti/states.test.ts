import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ParaTiError from "./error";
import Loading from "./loading";

describe("Para ti states (FIL-I60-4)", () => {
  it("the loading screen is the page as blocks: the switches, the deck and the field to ask (FIL-128)", () => {
    const html = renderToStaticMarkup(createElement(Loading));
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /aria-label="Cargando Para ti"/);
    assert.match(html, /data-skeleton="mazo"/);
    assert.match(html, /data-skeleton="pedir"/);
    // The deck sits in the box the page sizes it from, so nothing jumps when the page lands.
    assert.match(html, /class="pt-mazo"/);
  });

  it("the error boundary says it failed and offers a retry", () => {
    const html = renderToStaticMarkup(
      createElement(ParaTiError, { error: Object.assign(new Error("boom"), { digest: "x" }), reset: () => {} }),
    );
    assert.match(html, /Para ti no cargó/);
    assert.match(html, /Reintentar/);
  });
});
