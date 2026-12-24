import assert from "node:assert/strict";
import { describe, it } from "node:test";
import bolsa from "@/data/asi-le-pusieron.json";
import { PELIS_POR_PARTIDA, peliDe, reparte, type FilaBolsa } from "@/lib/juegos/asi-le-pusieron/bolsa";
import { esEsTitle, filaDeTmdb, posterSeguro, type TmdbPeliParaBolsa } from "@/lib/juegos/asi-le-pusieron/tmdb";
import { distintoDeVerdad } from "@/lib/juegos/asi-le-pusieron/titulos";

const peli = (cambios: Partial<TmdbPeliParaBolsa> = {}): TmdbPeliParaBolsa => ({
  id: 8363,
  title: "Supercool",
  original_title: "Superbad",
  original_language: "en",
  release_date: "2007-08-17",
  vote_count: 7000,
  translations: {
    translations: [
      { iso_3166_1: "US", iso_639_1: "en", data: { title: "" } },
      { iso_3166_1: "MX", iso_639_1: "es", data: { title: "Supercool" } },
      { iso_3166_1: "ES", iso_639_1: "es", data: { title: " Supersalidos " } },
    ],
  },
  alternative_titles: { titles: [] },
  images: { posters: [{ file_path: "/en.jpg", iso_639_1: "en", vote_average: 5 }] },
  ...cambios,
});

describe("«Así le pusieron»: a film from TMDB to the pool (FIL-107)", () => {
  it("reads the title Spain gave it from the es-ES translation", () => {
    assert.equal(esEsTitle(peli().translations), "Supersalidos");
    assert.equal(esEsTitle({ translations: [{ iso_3166_1: "MX", iso_639_1: "es", data: { title: "Supercool" } }] }), null);
    assert.equal(esEsTitle({ translations: [{ iso_3166_1: "ES", iso_639_1: "ca", data: { title: "Supersortits" } }] }), null);
    assert.equal(esEsTitle({ translations: [{ iso_3166_1: "ES", iso_639_1: "es", data: { title: "  " } }] }), null);
    assert.equal(esEsTitle(null), null);
  });

  it("makes the row: id, Mexican title, Spain's title, poster, year, votes", () => {
    assert.deepEqual(filaDeTmdb(peli()), [8363, "Supercool", "Supersalidos", "/en.jpg", 2007, 7000]);
  });

  it("uses the Mexican name the catalog would use", () => {
    const fila = filaDeTmdb(peli({ title: "El día de la marmota", original_title: "Groundhog Day", alternative_titles: { titles: [{ iso_3166_1: "MX", title: "Hechizo del tiempo" }] }, translations: { translations: [{ iso_3166_1: "ES", iso_639_1: "es", data: { title: "Atrapado en el tiempo" } }] } }));
    assert.equal(fila?.[1], "Hechizo del tiempo");
    assert.equal(fila?.[2], "Atrapado en el tiempo");
  });

  it("leaves out a film whose title in Spain is the Mexican one, the original one, or missing", () => {
    const es = (titulo: string) => ({ translations: [{ iso_3166_1: "ES", iso_639_1: "es", data: { title: titulo } }] });
    assert.equal(filaDeTmdb(peli({ translations: es("¡Supercool!") })), null, "only punctuation apart");
    assert.equal(filaDeTmdb(peli({ translations: es("Superbad") })), null, "Spain kept the original title");
    assert.equal(filaDeTmdb(peli({ translations: { translations: [] } })), null);
    assert.equal(filaDeTmdb(peli({ adult: true })), null);
  });

  it("leaves out a film that was also called in Mexico the way Spain calls it", () => {
    assert.equal(filaDeTmdb(peli({ alternative_titles: { titles: [{ iso_3166_1: "MX", title: "Súper cool" }, { iso_3166_1: "MX", title: "Supersalidos" }] } })), null);
    // TMDB's es-MX title counts too, even when the catalog shows another Mexican name.
    assert.equal(filaDeTmdb(peli({ title: "Supersalidos", alternative_titles: { titles: [{ iso_3166_1: "MX", title: "Supercool" }] } })), null);
  });

  it("never takes a poster that may be Spain's", () => {
    const posters = [
      { file_path: "/es.jpg", iso_639_1: "es", vote_average: 9 },
      { file_path: "/en-poco.jpg", iso_639_1: "en", vote_average: 5, vote_count: 2 },
      { file_path: "/en.jpg", iso_639_1: "en", vote_average: 5, vote_count: 9 },
      { file_path: "/limpio.jpg", iso_639_1: null, vote_average: 8 },
    ];
    assert.equal(posterSeguro(posters, "en"), "/en.jpg");
    assert.equal(posterSeguro([...posters, { file_path: "/mx.jpg", iso_639_1: "es", iso_3166_1: "MX" }], "en"), "/mx.jpg");
    assert.equal(posterSeguro([{ file_path: "/fr.jpg", iso_639_1: "fr" }, ...posters], "fr"), "/fr.jpg");
    assert.equal(posterSeguro([posters[0]!, posters[3]!], "en"), "/limpio.jpg");
    assert.equal(posterSeguro([posters[0]!], "en"), null);
    assert.equal(posterSeguro([posters[0]!], "es"), null, "a film in Spanish: its poster may still be the one from Spain");
    assert.equal(posterSeguro(null, "en"), null);
    assert.equal(filaDeTmdb(peli({ images: { posters: [posters[0]!] } })), null, "no safe poster, no row");
  });

  it("ships a pool a partida can be dealt from, with no film whose two titles are the same", () => {
    const filas = bolsa as unknown as FilaBolsa[];
    assert.ok(filas.length >= PELIS_POR_PARTIDA, `the pool has ${filas.length} films and a partida needs ${PELIS_POR_PARTIDA}`);
    assert.equal(new Set(filas.map((fila) => fila[0])).size, filas.length, "no film twice");
    for (const [id, mx, es, poster] of filas) {
      assert.ok(distintoDeVerdad(mx, es), `${id}: «${mx}» and «${es}» are the same title`);
      assert.match(poster ?? "", /^\/[\w-]+\.(jpg|png)$/, `${id}: poster`);
    }
    assert.ok(reparte(filas.map(peliDe), 7, []), "a partida comes out of it");
  });
});
