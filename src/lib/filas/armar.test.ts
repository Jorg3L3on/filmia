import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dichoDeSenales } from "@/lib/filas/dicho";
import { armarFilas, calidad, MIN_FILA, SIN_REPETIR, suGente, type Candidata, type Insumos, type Persona, type Vista } from "./armar";
import { nombreCorto } from "./nombres";

const now = new Date("2026-12-28T18:00:00Z");
const nolan: Persona = { id: 525, name: "Christopher Nolan", role: "director", profilePath: "/n.jpg" };
const deNiro: Persona = { id: 380, name: "Robert De Niro", role: "cast", profilePath: "/d.jpg" };
const flojo: Persona = { id: 9, name: "Actor Flojo", role: "cast", profilePath: null };
const GENRES = [28, 35, 18, 27, 878, 80, 16, 53];

const film = (n: number, change: Partial<Candidata> = {}): Candidata => ({
  id: `c${n}`, key: `M${n}`, kind: n % 6 === 0 ? "SERIES" : "MOVIE", name: `Peli ${n}`, year: 1970 + (n % 57), posterPath: `/${n}.jpg`,
  runtimeMinutes: 80 + (n % 70), imdb: 6.5 + (n % 25) / 10, votes: 1000 * (1 + (n % 400)), critics: null,
  genres: [GENRES[n % 8]!, GENRES[(n * 3 + 1) % 8]!], people: [], taste: (n % 10) / 10, since: null, ...change,
});
const vista = (n: number, rating: number | null, people: Persona[] = [], genres = [80, 53]): Vista => ({
  id: `v${n}`, key: `M9${n}`, name: `Vista ${n}`, kind: "MOVIE", posterPath: "/v.jpg", rating, stars: rating, at: new Date(now.getTime() - n * 86_400_000), genres, people,
});
const catalogo = Array.from({ length: 900 }, (_, index) => film(index + 1));
const insumos = (change: Partial<Insumos> = {}): Insumos => ({ now, day: "2026-12-28", kind: "all", catalogo, vistas: [], senales: [], ...change });

describe("Para ti: las filas", () => {
  it("fills a long page, the best of the year first, and is the same all day", () => {
    const filas = armarFilas(insumos());
    assert.ok(filas.length >= 40, `${filas.length} rows`);
    assert.equal(filas[0]!.title, "Lo mejor de 2026");
    assert.deepEqual(armarFilas(insumos()).map((fila) => fila.key), filas.map((fila) => fila.key));
    assert.equal(new Set(filas.map((fila) => fila.key)).size, filas.length);
  });

  it("does not bring a title back within twelve rows, and rows are not half empty", () => {
    const filas = armarFilas(insumos()).filter((fila) => fila.familia !== "pregunta" && fila.familia !== "gente");
    const last = new Map<string, number>();
    filas.forEach((fila, index) => {
      if (index < 20) assert.ok(fila.ids.length >= MIN_FILA, `${fila.title}: ${fila.ids.length}`);
      for (const id of fila.ids) {
        assert.ok(index - (last.get(id) ?? -99) >= SIN_REPETIR, `${id} repeats at ${index}`);
        last.set(id, index);
      }
    });
  });

  it("never shows what was already watched", () => {
    const seen = { ...vista(1, 9), id: "c7", key: "M7" };
    for (const fila of armarFilas(insumos({ vistas: [seen] }))) assert.ok(!fila.ids.includes("c7"));
  });

  it("a director rated high and an actor watched often get a row; someone rated low never does", () => {
    const vistas = [vista(1, 10, [nolan]), vista(2, 9, [nolan]), vista(3, 8, [nolan]), ...[4, 5, 6, 7, 8].map((n) => vista(n, 7, [deNiro])), ...[9, 10, 11, 12, 13, 14].map((n) => vista(n, 3, [flojo]))];
    assert.deepEqual(suGente(vistas).map((one) => one.name).sort(), ["Christopher Nolan", "Robert De Niro"]);
    const extra = [1001, 1002, 1003].map((n) => film(n, { people: [nolan] })).concat([1004, 1005, 1007].map((n) => film(n, { people: [deNiro] })));
    const filas = armarFilas(insumos({ vistas, catalogo: [...catalogo, ...extra] }));
    const director = filas.find((fila) => fila.key === "persona:525");
    assert.equal(director?.title, "Te falta de Nolan");
    assert.equal(director?.why, "3 vistas · 4.5★");
    assert.equal(filas.find((fila) => fila.key === "persona:380")?.title, "Más con De Niro");
    assert.ok(!filas.some((fila) => fila.key === "persona:9"));
  });

  it("a person with few films still gets their row: the broad rows leave those films alone", () => {
    const vistas = [1, 2, 3].map((n) => vista(n, 10, [nolan]));
    // The best of the whole catalog: every broad row would take them first.
    const own = [2001, 2002, 2003].map((n) => film(n, { people: [nolan], imdb: 9.2, votes: 2_000_000, taste: 1, year: 2010, genres: [28, 18] }));
    const fila = armarFilas(insumos({ vistas, catalogo: [...catalogo, ...own] })).find((one) => one.key === "persona:525");
    assert.deepEqual([...fila!.ids].sort(), ["c2001", "c2002", "c2003"]);
  });

  it("«me gustó» counts for the taste but is never shown as stars", () => {
    const vistas = [1, 2, 3].map((n) => ({ ...vista(n, 8, [nolan]), stars: null }));
    const own = [2001, 2002, 2003].map((n) => film(n, { people: [nolan] }));
    assert.equal(armarFilas(insumos({ vistas, catalogo: [...catalogo, ...own] })).find((one) => one.key === "persona:525")?.why, "3 vistas");
  });

  it("two people are not enough for «Tu gente», three are", () => {
    const three = [nolan, deNiro, { ...nolan, id: 7, name: "Otra Directora" }];
    const vistas = [1, 2, 3].map((n) => vista(n, 9, three));
    assert.equal(armarFilas(insumos({ vistas })).find((fila) => fila.familia === "gente")?.gente?.length, 3);
    assert.ok(!armarFilas(insumos({ vistas: [1, 2, 3].map((n) => vista(n, 9, three.slice(0, 2))) })).some((fila) => fila.familia === "gente"));
  });

  it("«Descansar» takes a theme out until its day; «Más» brings it up and «Menos» sends it down", () => {
    const at = (senales: Insumos["senales"]) => armarFilas(insumos({ senales })).findIndex((fila) => fila.key === "genero:27");
    const plain = at([]);
    assert.ok(plain > 0);
    assert.equal(armarFilas(insumos({ senales: [{ key: "g:27", gusto: 0, restUntil: new Date(now.getTime() + 1000) }] })).filter((fila) => fila.temas.includes("g:27")).length, 0);
    assert.equal(at([{ key: "g:27", gusto: 0, restUntil: new Date(now.getTime() - 1000) }]), plain);
    assert.ok(at([{ key: "g:27", gusto: 1, restUntil: null }]) < plain);
    const less = at([{ key: "g:27", gusto: -1, restUntil: null }]);
    assert.ok(less === -1 || less > plain);
  });

  it("rows about the same thing never touch", () => {
    const filas = armarFilas(insumos()).filter((fila) => fila.familia !== "pregunta");
    filas.forEach((fila, index) => {
      const before = filas[index - 1];
      const own = fila.temas.filter((tema) => !tema.startsWith("familia:"));
      if (before) assert.ok(!before.temas.some((tema) => own.includes(tema)), `${before.title} / ${fila.title}`);
    });
  });

  it("a route keeps its order and its watched films", () => {
    const ruta = { estreno: { tmdbId: 5, name: "Final", posterPath: null, backdropPath: null, date: "2027-01-10" }, title: "Antes de Final", ids: ["v1", "x2", "x3"], unseen: 2 };
    assert.deepEqual(armarFilas(insumos({ vistas: [vista(1, 8)], rutas: [ruta] })).find((fila) => fila.familia === "ruta")?.ids, ["v1", "x2", "x3"]);
    assert.ok(!armarFilas(insumos({ rutas: [{ ...ruta, unseen: 0 }] })).some((fila) => fila.familia === "ruta"));
  });

  it("only series when only series are on; an empty catalog gives no rows", () => {
    const kinds = new Map(catalogo.map((title) => [title.id, title.kind]));
    for (const fila of armarFilas(insumos({ kind: "SERIES" }))) for (const id of fila.ids) assert.equal(kinds.get(id), "SERIES");
    assert.deepEqual(armarFilas(insumos({ catalogo: [] })), []);
  });

  it("a question answered once is not asked again", () => {
    const asked = armarFilas(insumos()).find((fila) => fila.familia === "pregunta")!;
    assert.ok(asked);
    const again = armarFilas(insumos({ senales: [{ key: asked.key, gusto: 0, restUntil: null }] }));
    assert.ok(!again.some((fila) => fila.key === asked.key));
  });

  it("few votes do not make a masterpiece", () => {
    assert.ok(calidad({ imdb: 9.8, votes: 40, critics: null }) < calidad({ imdb: 8.2, votes: 500_000, critics: null }));
  });

  it("names people the way one says them", () => {
    assert.deepEqual(["Christopher Nolan", "Robert De Niro", "Guillermo del Toro", "Bong Joon-ho", "Gael García Bernal", "Zendaya"].map(nombreCorto), ["Nolan", "De Niro", "del Toro", "Bong Joon-ho", "Gael García Bernal", "Zendaya"]);
  });
});

describe("Tu gusto: what they told Para ti", () => {
  it("lists what still counts, in words, and leaves out rows only passed by", () => {
    const now = new Date("2026-12-28T18:00:00Z");
    const base = { label: "Terror", gusto: 0 as const, restUntil: null, pasos: 0 };
    assert.deepEqual(
      dichoDeSenales(
        [
          { ...base, key: "g:27", gusto: 1 },
          { ...base, key: "p:1", label: "Nolan", gusto: -1, restUntil: new Date("2027-01-04T18:00:00Z") },
          { ...base, key: "x", pasos: 2 },
          { ...base, key: "y", restUntil: new Date("2026-12-01T18:00:00Z") },
        ],
        now,
      ).map((line) => [line.name, line.said]),
      [
        ["Terror", "Más de esto."],
        ["Nolan", "Menos de esto. Descansa hasta el 4 de enero."],
      ],
    );
  });
});
