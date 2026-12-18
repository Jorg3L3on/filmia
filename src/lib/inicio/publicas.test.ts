import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { publicasOf, vistasLabel, type PublicaInput } from "./publicas";

const list = (n: number, extra: Partial<PublicaInput> = {}): PublicaInput => ({
  id: `l${n}`,
  slug: `lista-${n}`,
  name: `Lista ${n}`,
  source: "SELECCION",
  itemCount: 12,
  posters: [1, 2, 3].map((poster) => ({ catalogId: `c${n}${poster}`, posterPath: `/p${n}${poster}.jpg` })),
  ...extra,
});

describe("Listas públicas en Inicio (FIL-I85-7)", () => {
  it("is nothing without a published list with titles", () => {
    assert.equal(publicasOf([], new Map()), null);
    assert.equal(publicasOf([list(1, { itemCount: 0, posters: [] })], new Map()), null);
  });

  it("draws each list as a cover with its posters, where it comes from and how many you saw", () => {
    const publicas = publicasOf([list(1), list(2, { source: "DIJO", saidBy: "Ana Pérez" })], new Map([["l1", 3]]));
    assert.deepEqual(publicas?.portadas.map((portada) => [portada.name, portada.href, portada.origen, portada.line, portada.pct]), [
      ["Lista 1", "/listas/filmia/lista-1", "Selección de Filmia", "3 de 12 vistas", 25],
      ["Lista 2", "/listas/filmia/lista-2", "Lo dijo Ana Pérez", "0 de 12 vistas", 0],
    ]);
    assert.deepEqual(publicas?.portadas[0]!.posters, ["/p11.jpg", "/p12.jpg", "/p13.jpg"]);
    assert.equal(publicas?.todasLabel, "Ver las 2");
    assert.equal(publicas?.todasHref, "/listas/filmia");
  });

  it("shows six at most, counts them all in «Ver las N» and never says more seen than there are", () => {
    const publicas = publicasOf(Array.from({ length: 8 }, (_, index) => list(index + 1)), new Map([["l1", 40]]));
    assert.equal(publicas?.portadas.length, 6);
    assert.equal(publicas?.todasLabel, "Ver las 8");
    assert.equal(publicas?.portadas[0]!.line, "12 de 12 vistas");
    assert.equal(publicas?.portadas[0]!.pct, 100);
  });

  it("speaks in singular for a list of one", () => {
    assert.equal(vistasLabel(0, 1), "0 de 1 vista");
    assert.equal(publicasOf([list(1)], new Map())?.todasLabel, "Ver la lista");
  });
});
