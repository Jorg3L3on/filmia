import { parseStoredTmdbPeople, type TmdbPerson, type TmdbPersonRole } from "@/lib/tmdb-people";

/** «Ya los conocías» (FIL-I95-3): who of this film's cast and crew is already in your diary. */

export type ConocidosFilm = {
  catalogId: string;
  tmdbId: number;
  name: string;
  /** Your own stars (1-10), or null when you gave none. */
  rating: number | null;
  posterPath: string | null;
  people: unknown;
};

export type ConocidoFilm = { catalogId: string; tmdbId: number; name: string; rating: number | null };

export type Conocido = {
  id: number;
  name: string;
  role: TmdbPersonRole;
  profilePath: string | null;
  films: ConocidoFilm[];
};

const ROLE_ORDER: Record<TmdbPersonRole, number> = { director: 0, creator: 0, cast: 1, dp: 2, composer: 3 };
export const CONOCIDOS_LIMIT = 8;

/**
 * People of the current film who also appear in other films you watched. Each person shows once,
 * with their best-known role here; films are the other ones in the diary, best rated first.
 */
export const conocidosDe = (
  currentCatalogId: string,
  currentPeople: readonly TmdbPerson[],
  watched: readonly ConocidosFilm[],
  limit = CONOCIDOS_LIMIT,
): Conocido[] => {
  const others = watched.filter((film) => film.catalogId !== currentCatalogId);
  const byPerson = new Map<number, ConocidoFilm[]>();
  for (const film of others) {
    const seen = new Set<number>();
    for (const person of parseStoredTmdbPeople(film.people)) {
      if (seen.has(person.id)) {
        continue;
      }
      seen.add(person.id);
      const list = byPerson.get(person.id) ?? [];
      list.push({ catalogId: film.catalogId, tmdbId: film.tmdbId, name: film.name, rating: film.rating });
      byPerson.set(person.id, list);
    }
  }

  const result = new Map<number, Conocido>();
  for (const person of currentPeople) {
    // The score has no person page to open, so it is left out.
    if (person.role === "composer") {
      continue;
    }
    const films = byPerson.get(person.id);
    if (!films) {
      continue;
    }
    const known = result.get(person.id);
    if (known && ROLE_ORDER[known.role] <= ROLE_ORDER[person.role]) {
      continue;
    }
    result.set(person.id, {
      id: person.id,
      name: person.name,
      role: person.role,
      profilePath: person.profilePath ?? known?.profilePath ?? null,
      films: [...films].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name)),
    });
  }
  return [...result.values()]
    .sort((a, b) => b.films.length - a.films.length || ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.name.localeCompare(b.name))
    .slice(0, limit);
};

export const ROLE_LABEL: Record<TmdbPersonRole, string> = {
  director: "Dirección",
  creator: "Creación",
  cast: "Reparto",
  dp: "Fotografía",
  composer: "Música",
};
