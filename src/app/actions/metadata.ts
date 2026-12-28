"use server";

import { getStoredCatalogHits } from "@/app/actions/search-facts";
import { mergeStoredIntoRemote } from "@/lib/catalog-search";
import { metadataServicesConfigured, searchTmdbCatalogPage } from "@/lib/metadata";
import { loadPersonOscars } from "@/lib/person-oscars-load";
import { requireUserId } from "@/lib/session";
import {
  isPersonRole,
  isRealDirectorFor,
  type DirectorHit,
  type PersonFilmography,
  type PersonHit,
  type PersonRole,
} from "@/lib/person-filmography";
import {
  getTmdbPersonFilmography,
  searchTmdbMultiDirectors,
  searchTmdbPeople,
  TMDB_UNAVAILABLE_COPY,
  isMissingInTmdb,
  tmdbErrorMessage,
  type TmdbCatalogResult,
} from "@/lib/tmdb";

/** The director whose name is what was typed, for the «Ver filmografía» card (a real person only, FIL-I22-5). */
const directorNamed = async (query: string): Promise<DirectorHit | null> => {
  try {
    const hits = await searchTmdbMultiDirectors(query);
    return hits.find((hit) => isRealDirectorFor(hit, query)) ?? null;
  } catch {
    return null;
  }
};

/** What one search answers: a page of titles and how far the list goes (FIL-I22-4). */
export type TmdbDiscoverAnswer = {
  results: TmdbCatalogResult[];
  director: DirectorHit | null;
  error: string | null;
  page: number;
  totalPages: number;
  /** Titles TMDB has for the words, people taken off as far as this page knows. */
  total: number;
};

const NO_PAGE = { page: 1, totalPages: 0, total: 0 };

// Each action spends TMDB quota, so it needs a session like any other (FIL-I10-6 L3):
// Server Functions can be invoked by POSTing to any path, public ones included.
export const searchTmdbDiscover = async (query: string, page = 1): Promise<TmdbDiscoverAnswer> => {
  await requireUserId();
  if (!metadataServicesConfigured().tmdb) {
    return { results: [], director: null, error: TMDB_UNAVAILABLE_COPY, ...NO_PAGE };
  }
  const wanted = Number.isInteger(page) && page > 1 ? Math.min(page, 50) : 1;

  try {
    const [found, director, stored] = await Promise.all([
      searchTmdbCatalogPage(query, wanted),
      // The director card belongs to the first page only.
      wanted === 1 ? directorNamed(query) : Promise.resolve(null),
      // Local Catalog (name, original, alternates). A failure leaves TMDB's page.
      wanted === 1 ? getStoredCatalogHits(query).catch(() => []) : Promise.resolve([]),
    ]);
    return {
      results: mergeStoredIntoRemote(found.results, stored),
      director,
      error: null,
      page: found.page,
      totalPages: found.totalPages,
      total: Math.max(found.results.length, found.totalResults - found.people),
    };
  } catch (error) {
    return { results: [], director: null, error: tmdbErrorMessage(error), ...NO_PAGE };
  }
};

/** Buscar's «Persona» filter (FIL-131): the people of that name, whatever they do in films. */
export const searchPeople = async (query: string) => {
  await requireUserId();
  if (!metadataServicesConfigured().tmdb) {
    return { people: [] as PersonHit[], error: TMDB_UNAVAILABLE_COPY };
  }

  try {
    return { people: await searchTmdbPeople(query), error: null };
  } catch (error) {
    return { people: [] as PersonHit[], error: tmdbErrorMessage(error) };
  }
};

export type PersonFilmographyResult =
  | { ok: true; data: PersonFilmography }
  /** `missing`: TMDB has nobody with that id, so asking again changes nothing. */
  | { ok: false; error: string; missing?: boolean };

/** Filmography of one person and role (person view; the «Persona» filter with one clear match). */
export const loadPersonFilmography = async (
  personId: number,
  role: PersonRole,
): Promise<PersonFilmographyResult> => {
  await requireUserId();
  if (!metadataServicesConfigured().tmdb) {
    return { ok: false, error: TMDB_UNAVAILABLE_COPY };
  }
  if (!Number.isInteger(personId) || personId <= 0 || !isPersonRole(role)) {
    return { ok: false, error: "Esa persona no es válida.", missing: true };
  }

  try {
    const data = await getTmdbPersonFilmography(personId, role);
    // The person's Óscar (FIL-I43) ride along: same response, no skeleton of their own.
    const [oscars, photoEdge] = await Promise.all([
      loadPersonOscars(data.person.imdbId),
      import("@/lib/poster-ambient-server")
        .then(({ samplePhotoEdge }) => samplePhotoEdge(data.person.profilePath))
        .catch(() => null),
    ]);
    return { ok: true, data: { ...data, person: { ...data.person, photoEdge }, oscars } };
  } catch (error) {
    return { ok: false, error: tmdbErrorMessage(error), missing: isMissingInTmdb(error) };
  }
};
