import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ParaTiError from "./error";
import Loading from "./loading";

describe("Para ti states (FIL-I60-4)", () => {
  it("the loading screen is La lectura's heading with the bets and the question as blocks (FIL-I65-5)", () => {
    const html = renderToStaticMarkup(createElement(Loading));
    assert.match(html, /Tres apuestas para empezar/);
    assert.match(html, /aria-busy="true"/);
    assert.equal((html.match(/data-skeleton="bet"/g) ?? []).length, 3);
    assert.doesNotMatch(html, /¿Qué se te antoja\?/);
  });

  it("the error boundary says it failed and offers a retry", () => {
    const html = renderToStaticMarkup(
      createElement(ParaTiError, { error: Object.assign(new Error("boom"), { digest: "x" }), reset: () => {} }),
    );
    assert.match(html, /Para ti no cargó/);
    assert.match(html, /Reintentar/);
  });
});
