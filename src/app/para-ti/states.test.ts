import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ParaTiError from "./error";
import Loading from "./loading";

describe("Para ti states (FIL-I60-4)", () => {
  it("the loading screen is «Para ti hoy» with the pick and the request field as blocks (FIL-I66)", () => {
    const html = renderToStaticMarkup(createElement(Loading));
    assert.match(html, /Para ti hoy\./);
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /data-skeleton="pick"/);
    assert.match(html, /data-skeleton="ask"/);
    assert.doesNotMatch(html, /Tres apuestas/);
  });

  it("the error boundary says it failed and offers a retry", () => {
    const html = renderToStaticMarkup(
      createElement(ParaTiError, { error: Object.assign(new Error("boom"), { digest: "x" }), reset: () => {} }),
    );
    assert.match(html, /Para ti no cargó/);
    assert.match(html, /Reintentar/);
  });
});
