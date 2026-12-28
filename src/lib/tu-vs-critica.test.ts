import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { hasCritica, TuVsCritica } from "@/components/ficha/vista/TuVsCritica";

const none = { imdbRating: null, rtScore: null, metascore: null, awardLabel: null };

test("sin ningún dato de la crítica la parte no aparece", () => {
  assert.equal(hasCritica(none), false);
  const html = renderToStaticMarkup(
    createElement(TuVsCritica, { ...none, name: "Barbie", rating: 8, imdbHref: null }),
  );
  assert.equal(html, "");
});

test("tu calificación aparece junto a la de IMDb y Rotten Tomatoes", () => {
  const input = { ...none, imdbRating: 6.8, rtScore: 88 };
  assert.equal(hasCritica(input), true);
  const html = renderToStaticMarkup(
    createElement(TuVsCritica, { ...input, name: "Barbie", rating: 8, imdbHref: null }),
  );
  assert.match(html, /Tú <span[^>]*aria-label="4\.0 de 5 estrellas"/);
  assert.match(html, /IMDb 6\.8/);
  assert.match(html, /88%/);
});
