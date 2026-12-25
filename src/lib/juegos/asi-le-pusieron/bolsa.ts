import { seededShuffle } from "@/lib/juegos/seed";
import { OPCIONES_POSTER, RONDAS, type Contenido, type Peli } from "@/lib/juegos/asi-le-pusieron/core";
import { distintoDeVerdad, mismoTitulo } from "@/lib/juegos/asi-le-pusieron/titulos";

/**
 * «Así le pusieron» (FIL-107): the pool of films and how a partida is dealt from it. Pure.
 *
 * The pool is `src/data/asi-le-pusieron.json`: well-known films whose title in Spain really
 * differs from the Mexican one. Each row is `[tmdbId, título en México, título en España, póster,
 * año, votos]`. `npm run juegos:asi` builds it from TMDB (the title in Spain is TMDB's es-ES
 * translation) and overwrites the file.
 *
 * PROVISIONAL (2026-12-24): the file in the repo was not built by that script, which needs
 * TMDB_API_KEY. Its 38 rows were listed by hand: ids, Mexican titles and posters from the seeded
 * test catalog, votes 0. Each title in Spain was checked against the film's article in Spanish
 * Wikipedia, not against TMDB. Run the script to replace it with TMDB's data.
 */

export type FilaBolsa = readonly [id: number, mx: string, es: string, poster: string | null, anio: number | null, votos: number];

export const peliDe = ([id, mx, es, poster, anio]: FilaBolsa): Peli => ({ id: String(id), mx, es, poster, anio });

/** Films one partida shows: four to recognize with three decoys each, and four to retitle. */
export const PELIS_POR_PARTIDA = RONDAS * OPCIONES_POSTER + RONDAS;

/**
 * Whether a film belongs in the pool. Its title in Spain must exist, really differ from the
 * Mexican one and not be just the original title: a poster already shows that one, so finding the
 * film would take no thought.
 */
export const entraEnLaBolsa = (film: { mx: string; es: string | null; original: string | null; poster: string | null }) =>
  film.es != null && film.poster != null && distintoDeVerdad(film.mx, film.es) && (film.original == null || !mismoTitulo(film.es, film.original));

/**
 * One partida's films, the same for the same seed. Films the room already saw are left for later
 * while there are enough others. Null when the pool is too small to deal from.
 */
export const reparte = (bolsa: readonly Peli[], seed: number, vistos: readonly string[] = []): { contenido: Contenido; usados: string[] } | null => {
  if (bolsa.length < PELIS_POR_PARTIDA) return null;
  const ya = new Set(vistos);
  const mezcla = seededShuffle(bolsa, `${seed}:bolsa`);
  const frescas = mezcla.filter((peli) => !ya.has(peli.id));
  const protagonistas = (frescas.length >= RONDAS * 2 ? frescas : mezcla).slice(0, RONDAS * 2);
  const elegidas = new Set(protagonistas.map((peli) => peli.id));
  const relleno = mezcla.filter((peli) => !elegidas.has(peli.id));
  const otras = OPCIONES_POSTER - 1;
  return {
    contenido: {
      posters: protagonistas.slice(0, RONDAS).map((correcta, index) => ({ correcta, otras: relleno.slice(index * otras, (index + 1) * otras) })),
      inventos: protagonistas.slice(RONDAS),
    },
    usados: protagonistas.map((peli) => peli.id),
  };
};
