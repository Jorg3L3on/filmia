/**
 * FIL-96 · Barbie's ficha is the fixed page Plania photographs on the test copy. Its Title id is
 * fixed so the path `/titulos/${BARBIE_TITLE_ID}` is the same on every fresh seed, and its Catalog
 * row carries the poster colour and a synopsis so the page is complete without TMDB.
 */
export const BARBIE_TITLE_ID = "cmaudit0titulo0barbie001";

export const BARBIE_CATALOG = {
  tmdbId: 346698,
  posterPath: "/lF3ViyfgJ8VEwQSlqPhuhm6WW43.jpg",
  /** Space-separated RGB, the format of `Catalog.posterAmbient`. */
  posterAmbient: "214 92 140",
  overview:
    "Barbie vive en Barbieland, un mundo perfecto de muñecas. Cuando empieza a tener pensamientos sobre la muerte, viaja al mundo real en busca de respuestas.",
};
