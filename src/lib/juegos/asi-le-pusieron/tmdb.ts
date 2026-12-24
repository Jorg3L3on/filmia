import { mxAlternativeTitles, resolveCatalogTitles, type TmdbAlternativeTitlesPayload, type TmdbTranslationsPayload } from "@/lib/tmdb-details";
import { entraEnLaBolsa, type FilaBolsa } from "@/lib/juegos/asi-le-pusieron/bolsa";
import { distintoDeVerdad } from "@/lib/juegos/asi-le-pusieron/titulos";

/**
 * «Así le pusieron» (FIL-107): from what TMDB says about a film to its row in the pool. Pure: the
 * calls are in `scripts/asi-le-pusieron.ts`.
 *
 * One details call per film is enough, in es-MX with `translations`, `alternative_titles` and
 * `images` appended: the title Spain gave it is the es-ES translation, the Mexican one follows the
 * catalog's own rule, and the poster is picked so that it does not give the answer away.
 */

export type TmdbPoster = { file_path?: string | null; iso_639_1?: string | null; iso_3166_1?: string | null; vote_average?: number; vote_count?: number };

export type TmdbPeliParaBolsa = {
  id: number;
  title?: string;
  original_title?: string;
  original_language?: string;
  release_date?: string;
  poster_path?: string | null;
  vote_count?: number;
  adult?: boolean;
  translations?: TmdbTranslationsPayload;
  alternative_titles?: TmdbAlternativeTitlesPayload;
  images?: { posters?: TmdbPoster[] };
};

/** What to ask TMDB for, with `language=es-MX`. */
export const BOLSA_APPEND = "translations,alternative_titles,images";
/** Posters in Spanish, in English and without words; the film's own language is added per film. */
export const BOLSA_IDIOMAS_DE_POSTER = ["es", "en", "null"] as const;

const limpio = (texto: string | null | undefined) => texto?.trim() || null;

/** The es-ES translation's title: what the film is called in Spain. Null when TMDB has none. */
export const esEsTitle = (payload: TmdbTranslationsPayload | null | undefined) => {
  for (const item of payload?.translations ?? []) {
    if (item?.iso_3166_1 !== "ES" || item.iso_639_1 !== "es") continue;
    const titulo = limpio(item.data?.title);
    if (titulo) return titulo;
  }
  return null;
};

const mejor = (posters: readonly TmdbPoster[]) =>
  [...posters].sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0) || (b.vote_count ?? 0) - (a.vote_count ?? 0))[0]?.file_path ?? null;

/**
 * A poster that cannot carry the title Spain gave the film: the Mexican one when TMDB says which
 * that is, else one in the film's own language, in English, or without words. A poster in Spanish
 * of no known country may be Spain's, with the answer printed on it, so it is never used.
 */
export const posterSeguro = (posters: readonly TmdbPoster[] | null | undefined, idiomaOriginal: string | null | undefined) => {
  const con = (posters ?? []).filter((poster) => limpio(poster.file_path) != null);
  const deMexico = con.filter((poster) => poster.iso_639_1 === "es" && poster.iso_3166_1 === "MX");
  const delOriginal = idiomaOriginal && idiomaOriginal !== "es" ? con.filter((poster) => poster.iso_639_1 === idiomaOriginal) : [];
  const enIngles = con.filter((poster) => poster.iso_639_1 === "en");
  const sinLetras = con.filter((poster) => poster.iso_639_1 == null);
  return mejor(deMexico) ?? mejor(delOriginal) ?? mejor(enIngles) ?? mejor(sinLetras);
};

/**
 * The film's row in the pool, or null when it does not belong: no title from Spain, the same title
 * as in Mexico (under any of its Mexican names), just the original title, or no safe poster.
 */
export const filaDeTmdb = (peli: TmdbPeliParaBolsa): FilaBolsa | null => {
  if (peli.adult) return null;
  const es = esEsTitle(peli.translations);
  const original = limpio(peli.original_title);
  const deMexico = mxAlternativeTitles(peli.alternative_titles);
  const { name: mx } = resolveCatalogTitles({ esMxName: peli.title, originalName: original, mxTitles: deMexico, enUsName: null });
  const poster = posterSeguro(peli.images?.posters, peli.original_language);
  if (!mx || !entraEnLaBolsa({ mx, es, original, poster })) return null;
  // Spain's title may be one of the names the film also had in Mexico: then it tells nothing apart.
  if ([limpio(peli.title), ...deMexico].some((otro) => otro != null && !distintoDeVerdad(otro, es!))) return null;
  const anio = Number(peli.release_date?.slice(0, 4));
  return [peli.id, mx, es!, poster, Number.isInteger(anio) && anio > 1800 ? anio : null, peli.vote_count ?? 0];
};
