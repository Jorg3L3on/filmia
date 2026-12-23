import { loadWatchedFilms } from "@/lib/people/store";
import type { ConocidosFilm } from "@/lib/people/conocidos";

/** The watched films of the person with their stored people, for «Ya los conocías». */
export const loadConocidosLibrary = async (userId: string): Promise<ConocidosFilm[]> => {
  const rows = await loadWatchedFilms(userId);
  return rows.map(({ title, film }) => ({
    catalogId: film.id,
    tmdbId: film.tmdbId,
    name: film.name,
    rating: title.rating ?? null,
    posterPath: film.posterPath,
    people: film.tmdbPeople,
  }));
};
