import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ParaTiError from "./error";
import Loading from "./loading";

describe("Para ti states (FIL-I60-4)", () => {
  it("the loading screen is the page with empty covers: the title and «Se me antoja…» already work", () => {
    const html = renderToStaticMarkup(createElement(Loading));
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /aria-label="Cargando Para ti"/);
    assert.match(html, /<h1[^>]*>Para ti<\/h1>/);
    assert.match(html, /href="\/para-ti\/antojo"/);
    assert.equal(html.match(/data-skeleton="fila"/g)?.length, 3);
  });

  it("the error boundary says it failed and offers a retry", () => {
    const html = renderToStaticMarkup(
      createElement(ParaTiError, { error: Object.assign(new Error("boom"), { digest: "x" }), reset: () => {} }),
    );
    assert.match(html, /Para ti no cargó/);
    assert.match(html, /Reintentar/);
  });
});
