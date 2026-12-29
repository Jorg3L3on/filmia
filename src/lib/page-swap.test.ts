import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { recordVisit, saveCurrentScroll, type NavEntry } from "@/lib/nav-origin";
import { isPageSwap, listenForSwaps, type SwapHost } from "@/lib/page-swap";

const PREVIEW = "/titulos/tmdb/pelicula/857";
const OWN = "/titulos/ryan";

/** A tab with a real history list, as Next writes it. */
const openTab = (first: string) => {
  const base = "https://filmia.test";
  const entries = [first];
  let at = 0;
  let onPop = () => {};
  const host: SwapHost = {
    history: {
      pushState: (_data, _unused, url) => {
        entries.splice(at + 1, Infinity, String(url ?? entries[at]));
        at += 1;
      },
      replaceState: (_data, _unused, url) => {
        entries[at] = String(url ?? entries[at]);
      },
    },
    location: { get href() { return `${base}${entries[at]}`; } },
    addEventListener: (_type, listener) => {
      onPop = listener;
    },
  };
  listenForSwaps(host);
  let stack: NavEntry[] = [];
  const visit = (back = false) => {
    const href = entries[at]!;
    const result = recordVisit(stack, href, { back, swapped: isPageSwap(stack.at(-1)?.href, href) });
    stack = result.stack;
    return result;
  };
  visit();
  return {
    entries,
    trail: () => stack.map((entry) => entry.href),
    scroll: (y: number) => {
      stack = saveCurrentScroll(stack, entries[at]!, y);
    },
    push: (href: string) => {
      host.history.pushState(null, "", href);
      return visit();
    },
    replace: (href: string, seen = true) => {
      host.history.replaceState(null, "", href);
      return seen ? visit() : null;
    },
    back: () => {
      at -= 1;
      onPop();
      return visit(true);
    },
  };
};

describe("page-swap (FIL-163)", () => {
  it("una película que ya tienes: la redirección es un solo paso y volver recupera el lugar", () => {
    const tab = openTab("/para-ti");
    tab.scroll(2830);
    tab.push(PREVIEW);
    tab.replace(OWN);
    assert.deepEqual(tab.trail(), ["/para-ti", OWN]);
    const back = tab.back();
    assert.equal(back.kind, "pop");
    assert.equal(back.restored?.scrollY, 2830);
    assert.deepEqual(tab.trail(), ["/para-ti"]);
  });

  it("una redirección tras otra, aunque la del medio no se llegue a ver", () => {
    const tab = openTab("/para-ti");
    tab.push("/titulos/catalogo");
    tab.replace(PREVIEW, false);
    tab.replace(OWN);
    assert.deepEqual(tab.trail(), ["/para-ti", OWN]);
  });

  it("abrir otra película desde una ficha sigue siendo un paso nuevo", () => {
    const tab = openTab("/para-ti");
    tab.push(PREVIEW);
    tab.push(OWN);
    assert.deepEqual(tab.trail(), ["/para-ti", PREVIEW, OWN]);
    assert.equal(tab.back().kind, "pop");
    assert.deepEqual(tab.trail(), ["/para-ti", PREVIEW]);
  });

  it("un cambio viejo no cuenta para la visita siguiente", () => {
    const tab = openTab("/para-ti");
    tab.push(PREVIEW);
    tab.replace(OWN);
    tab.push(PREVIEW);
    tab.push(OWN);
    assert.deepEqual(tab.trail(), ["/para-ti", OWN, PREVIEW, OWN]);
  });

  it("lo que se reescribe en la misma página no es un cambio", () => {
    const tab = openTab("/buscar?q=ryan");
    tab.replace("/buscar?q=ryan&tipo=pelicula");
    assert.deepEqual(tab.trail(), ["/buscar?q=ryan&tipo=pelicula"]);
    tab.push(OWN);
    assert.deepEqual(tab.trail(), ["/buscar?q=ryan&tipo=pelicula", OWN]);
  });

  it("salir a la página de abajo (borrar una lista) no la deja dos veces", () => {
    const tab = openTab("/listas");
    tab.push("/listas/a");
    tab.replace("/listas");
    assert.deepEqual(tab.trail(), ["/listas"]);
  });
});
