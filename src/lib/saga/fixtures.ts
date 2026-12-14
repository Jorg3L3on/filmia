import type { TmdbCollectionPayload } from "./index";

/**
 * Sample collections shaped like TMDB's `GET /collection/{id}` (es-MX) for the
 * three sagas in Jorge's request (FIL-I77). Parts are deliberately not in
 * release order, as TMDB sometimes sends them. Tests and the lab only: never
 * read at request time.
 */

export const SAMPLE_ALIEN_COLLECTION: TmdbCollectionPayload = {
  id: 8091,
  name: "Alien - Colección",
  parts: [
    { id: 8077, title: "Alien³", original_title: "Alien³", release_date: "1992-05-22", poster_path: "/sample-alien-3.jpg", media_type: "movie" },
    { id: 348, title: "Alien: el octavo pasajero", original_title: "Alien", release_date: "1979-05-25", poster_path: "/sample-alien.jpg", media_type: "movie" },
    { id: 945961, title: "Alien: Romulus", original_title: "Alien: Romulus", release_date: "2024-08-13", poster_path: "/sample-alien-romulus.jpg", media_type: "movie" },
    { id: 679, title: "Aliens: el regreso", original_title: "Aliens", release_date: "1986-07-18", poster_path: "/sample-aliens.jpg", media_type: "movie" },
    { id: 8078, title: "Alien: la resurrección", original_title: "Alien Resurrection", release_date: "1997-11-12", poster_path: "/sample-alien-4.jpg", media_type: "movie" },
  ],
};

export const SAMPLE_HANNIBAL_COLLECTION: TmdbCollectionPayload = {
  id: 9743,
  name: "Hannibal Lecter - Colección",
  parts: [
    { id: 9533, title: "Dragón rojo", original_title: "Red Dragon", release_date: "2002-10-02", poster_path: "/sample-red-dragon.jpg", media_type: "movie" },
    { id: 274, title: "El silencio de los inocentes", original_title: "The Silence of the Lambs", release_date: "1991-02-01", poster_path: "/sample-silence.jpg", media_type: "movie" },
    { id: 1248, title: "Hannibal: el origen del mal", original_title: "Hannibal Rising", release_date: "2007-02-06", poster_path: null, media_type: "movie" },
    { id: 9740, title: "Hannibal", original_title: "Hannibal", release_date: "2001-02-08", poster_path: "/sample-hannibal.jpg", media_type: "movie" },
  ],
};

export const SAMPLE_BEFORE_COLLECTION: TmdbCollectionPayload = {
  id: 87096,
  name: "Antes del amanecer - Colección",
  parts: [
    { id: 132344, title: "Antes de la medianoche", original_title: "Before Midnight", release_date: "2013-01-20", poster_path: "/sample-before-midnight.jpg", media_type: "movie" },
    { id: 76, title: "Antes del amanecer", original_title: "Before Sunrise", release_date: "1995-01-27", poster_path: "/sample-before-sunrise.jpg", media_type: "movie" },
    { id: 80, title: "Antes del atardecer", original_title: "Before Sunset", release_date: "2004-02-10", poster_path: "/sample-before-sunset.jpg", media_type: "movie" },
  ],
};

/** The same saga as TMDB names it in Jorge's capture (FIL-IDEA39): «Antes de...». */
export const SAMPLE_BEFORE_DOTS_COLLECTION: TmdbCollectionPayload = {
  ...SAMPLE_BEFORE_COLLECTION,
  name: "Antes de... - Colección",
};
