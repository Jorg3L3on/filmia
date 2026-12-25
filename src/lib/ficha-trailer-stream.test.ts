import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToReadableStream } from "react-dom/server";
import { TitleActionsBlock } from "@/app/titulos/[id]/title-sections";
import type { FichaTrailer } from "@/components/ficha/TrailerButton";
import type { TitleFichaActions } from "@/components/TitleFichaActions";

type ActionsProps = ComponentProps<typeof TitleFichaActions>;

const title = {
  id: "t1",
  name: "La jetée",
  kind: "MOVIE",
  watchedAt: null,
  watchedUndated: false,
  rating: null,
  listItems: [],
} as unknown as Parameters<typeof TitleActionsBlock>[0]["title"];

const actions = (trailerPromise: Promise<FichaTrailer | null>) =>
  TitleActionsBlock({
    title,
    listsPromise: Promise.resolve([]),
    pinnedPromise: Promise.resolve(null),
    trailerPromise,
  }) as Promise<ReactElement<ActionsProps>>;

const stream = async (element: ReactElement) => {
  const router = { push: () => {}, refresh: () => {} } as never;
  const body = await renderToReadableStream(createElement(AppRouterContext.Provider, { value: router }, element));
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const rest = async () => {
    let html = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        return html;
      }
      html += decoder.decode(value, { stream: true });
    }
  };
  return { first: decoder.decode((await reader.read()).value, { stream: true }), rest };
};

describe("ficha actions with the trailer still on its way (FIL-117)", () => {
  it("sends every action before TMDB answers, then the trailer in its own place", { timeout: 5000 }, async () => {
    let answer: (trailer: FichaTrailer | null) => void = () => {};
    const { first, rest } = await stream(await actions(new Promise((resolve) => (answer = resolve))));
    for (const label of ["Ver esta noche", "Agregar a Quiero ver", "Marcar como vista", "Agregar a una lista"]) {
      assert.ok(first.includes(`aria-label="${label}"`), label);
    }
    // The white button's place is held at its height, with nothing to tap in it.
    assert.match(first, /shimmer h-\[3\.25rem\]/);
    assert.doesNotMatch(first, /Tráiler<\/button>|Quiero ver<\/button>/);
    answer({ key: "dQw4w9WgXcQ", backdropSrc: null });
    assert.match(await rest(), /h-\[3\.25rem\][^>]*>.*Tráiler<\/button>/);
  });

  it("offers «Quiero ver» when TMDB has no trailer", { timeout: 5000 }, async () => {
    let answer: (trailer: FichaTrailer | null) => void = () => {};
    const { rest } = await stream(await actions(new Promise((resolve) => (answer = resolve))));
    answer(null);
    assert.match(await rest(), /h-\[3\.25rem\][^>]*>.*Quiero ver<\/button>/);
  });

  it("the preview hands the promise over too, and a watched film's trailer waits alone at the end", async () => {
    const preview = await readFile("src/app/titulos/tmdb/[kind]/[tmdbId]/page.tsx", "utf8");
    assert.match(preview, /trailer=\{trailerPromise\}/);
    assert.match(preview, /await Promise\.all\(\[listsPromise, cinemaPromise\]\)/);
    const owned = await readFile("src/app/titulos/[id]/page.tsx", "utf8");
    assert.match(owned, /<Suspense fallback=\{[^}]+\}>\s*<TrailerAlFinal/);
  });
});
