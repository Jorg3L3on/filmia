import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OriginalTitle } from "@/components/OriginalTitle";
import { PosterTile } from "@/components/PosterTile";
import { toCoverflowTitle, type CoverflowSource } from "@/lib/coverflow-title";
import { originalTitleToShow, sameTitle, titleAccessibleName } from "@/lib/title-names";

describe("title names (FIL-I48-3)", () => {
  it("shows the original when it reads differently", () => {
    assert.equal(originalTitleToShow("Luna nueva", "New Moon"), "New Moon");
    assert.equal(titleAccessibleName("Luna nueva", "New Moon"), "Luna nueva (New Moon)");
  });

  it("shows one title when both match, ignoring case and spacing", () => {
    assert.equal(sameTitle("Amélie", " amélie "), true);
    assert.equal(sameTitle("Roma", "Roma  "), true);
    assert.equal(originalTitleToShow("Roma", "ROMA"), null);
    assert.equal(titleAccessibleName("Roma", "Roma"), "Roma");
  });

  it("shows one title when there is no original", () => {
    assert.equal(originalTitleToShow("Luna nueva", null), null);
    assert.equal(originalTitleToShow("Luna nueva", undefined), null);
    assert.equal(originalTitleToShow("Luna nueva", "   "), null);
    assert.equal(titleAccessibleName("Luna nueva", null), "Luna nueva");
  });

  it("a translated title is never folded into the original", () => {
    assert.equal(originalTitleToShow("El perfume", "Das Parfum"), "Das Parfum");
  });
});

describe("OriginalTitle", () => {
  const render = (props: Parameters<typeof OriginalTitle>[0]) => renderToStaticMarkup(createElement(OriginalTitle, props));

  it("draws the original under the Mexican title, read as «Título original»", () => {
    const html = render({ name: "Luna nueva", originalName: "New Moon" });
    assert.match(html, /data-original-title/);
    assert.match(html, /New Moon/);
    assert.match(html, /class="sr-only">Título original: </);
    assert.match(html, /truncate/);
  });

  it("shows the visible label on the ficha", () => {
    const html = render({ name: "Luna nueva", originalName: "New Moon", labeled: true });
    assert.match(html, />Título original<\/span>/);
    assert.doesNotMatch(html, /sr-only/);
  });

  it("draws nothing when the titles match or there is no original", () => {
    assert.equal(render({ name: "Roma", originalName: "Roma" }), "");
    assert.equal(render({ name: "Roma", originalName: null }), "");
  });
});

describe("PosterTile accessible name", () => {
  const render = (props: Parameters<typeof PosterTile>[0]) => renderToStaticMarkup(createElement(PosterTile, props));

  it("names the original when the titles differ", () => {
    const html = render({ href: "/titulos/t1", name: "Luna nueva", originalName: "New Moon", year: 2009 });
    assert.match(html, /aria-label="Luna nueva \(New Moon\), 2009"/);
  });

  it("keeps the old name when the titles match", () => {
    const html = render({ href: "/titulos/t2", name: "Roma", originalName: "Roma", year: 2018 });
    assert.match(html, /aria-label="Roma \(2018\)"/);
  });
});

describe("deck cards carry the original title", () => {
  const source: CoverflowSource = {
    id: "t1",
    name: "Luna nueva",
    originalName: "New Moon",
    kind: "MOVIE",
    year: 2009,
    rating: null,
    posterPath: null,
    platform: null,
    imdbRating: null,
    watchedAt: null,
    review: null,
    seriesStatus: null,
    watchProvidersMx: null,
    tmdbGenres: null,
  };

  it("keeps originalName on the card", () => {
    assert.equal(toCoverflowTitle(source).originalName, "New Moon");
  });

  it("is null when the source has none", () => {
    assert.equal(toCoverflowTitle({ ...source, originalName: undefined }).originalName, null);
  });
});
