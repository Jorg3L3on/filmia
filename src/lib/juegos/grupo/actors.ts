import type { GrupoCandidate } from "@/lib/juegos/grupo/core";
import { seededShuffle } from "@/lib/juegos/seed";
import { personRoleFilms } from "@/lib/people/core";
import type { TmdbCombinedCredits } from "@/lib/person-filmography";

/**
 * «¿Quién tiene más películas?» (FIL-I72-3), the pure half: who can be asked about, how a person's
 * movies are counted, and which people are worth a TMDB call. The database and TMDB live in
 * `store.ts`.
 */

/** Someone must be in at least this many films of the catalog to be asked about (the popularity floor). */
export const ACTOR_MIN_APPEARANCES = 2;
/** Fewer acted movies than this make a dull card: nobody guesses between 1 and 2. */
export const ACTOR_MIN_MOVIES = 5;
/** A count older than this is counted again. */
export const ACTOR_STALE_DAYS = 90;
/** The most TMDB calls one partida may start; the cache grows a little every night out. */
export const ACTOR_FETCH_CAP = 48;
/** How many of the most-seen people the deal draws from. */
export const ACTOR_SHORTLIST = 400;

export type ActorSeen = { id: number; name: string; profilePath: string | null; appearances: number };

/**
 * People in the cast of the catalog's films, by how many of them they are in. `tmdbPeople` is the
 * jsonb of each `Catalog` row (`[{ id, name, role, profilePath? }]`); anything malformed is skipped.
 */
export const actorsSeen = (rows: readonly unknown[]): ActorSeen[] => {
  const seen = new Map<number, ActorSeen>();
  for (const stored of rows) {
    if (!Array.isArray(stored)) continue;
    const inThisFilm = new Set<number>();
    for (const person of stored) {
      const { id, name, role, profilePath } = (person ?? {}) as Record<string, unknown>;
      if (role !== "cast" || typeof id !== "number" || !Number.isInteger(id) || typeof name !== "string" || !name.trim()) continue;
      if (inThisFilm.has(id)) continue;
      inThisFilm.add(id);
      const entry = seen.get(id);
      if (entry) {
        entry.appearances += 1;
        if (!entry.profilePath && typeof profilePath === "string" && profilePath) entry.profilePath = profilePath;
      } else {
        seen.set(id, { id, name: name.trim(), profilePath: typeof profilePath === "string" && profilePath ? profilePath : null, appearances: 1 });
      }
    }
  }
  return [...seen.values()]
    .filter((person) => person.appearances >= ACTOR_MIN_APPEARANCES)
    .sort((a, b) => b.appearances - a.appearances || a.id - b.id)
    .slice(0, ACTOR_SHORTLIST);
};

/**
 * Movies an actor has been in: TMDB `combined_credits.cast`, movies only, already released, with
 * enough votes to be a real release (this also leaves out most shorts), without documentaries,
 * appearances as themself, archive footage, voices or uncredited parts.
 */
export const countActedMovies = (credits: TmdbCombinedCredits, today: string) =>
  personRoleFilms(credits, "reparto", today).length;

export type StoredActor = { tmdbId: number; name: string; profilePath: string | null; movieCount: number; fetchedAt: Date };

const DAY_MS = 86_400_000;
export const isStaleActor = (actor: Pick<StoredActor, "fetchedAt">, now: Date) =>
  now.getTime() - actor.fetchedAt.getTime() > ACTOR_STALE_DAYS * DAY_MS;

/**
 * Whom to ask TMDB about this time: people with no count first, then stale ones, in a seeded
 * order so every partida widens the cache in a different direction. At most `cap`.
 */
export const actorsToFetch = (
  shortlist: readonly ActorSeen[],
  stored: readonly StoredActor[],
  seed: string,
  now: Date,
  cap = ACTOR_FETCH_CAP,
): ActorSeen[] => {
  const byId = new Map(stored.map((actor) => [actor.tmdbId, actor]));
  const missing = shortlist.filter((person) => !byId.has(person.id));
  const stale = shortlist.filter((person) => {
    const actor = byId.get(person.id);
    return actor != null && isStaleActor(actor, now);
  });
  return [...seededShuffle(missing, `actors-missing|${seed}`), ...seededShuffle(stale, `actors-stale|${seed}`)].slice(0, cap);
};

/** A stored count as a card the engine can chain: `person` and the photo in `posterPath`. */
export const actorCandidate = (actor: Pick<StoredActor, "tmdbId" | "name" | "profilePath" | "movieCount">): GrupoCandidate => ({
  id: `p${actor.tmdbId}`,
  name: actor.name,
  originalName: null,
  year: null,
  posterPath: actor.profilePath,
  posterAmbient: null,
  imdbRating: null,
  imdbVotes: null,
  runtimeMinutes: null,
  revenueUsd: null,
  budgetUsd: null,
  awards: null,
  person: true,
  movieCount: actor.movieCount,
});
