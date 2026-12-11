import { and, eq, gte, inArray } from "drizzle-orm";
import { catalog, db, grupoActors } from "@/db";
import {
  ACTOR_MIN_MOVIES,
  actorCandidate,
  actorsSeen,
  actorsToFetch,
  countActedMovies,
  type ActorSeen,
  type StoredActor,
} from "@/lib/juegos/grupo/actors";
import type { GrupoCandidate } from "@/lib/juegos/grupo/core";
import { todayIso } from "@/lib/people/core";
import { getTmdbPersonCredits } from "@/lib/tmdb";

/**
 * Actores (FIL-I72-3) on the server: the database and TMDB half. Not `server-only` so the database
 * test can run it under tsx; nothing on the client imports it.
 */

/** TMDB asked in small groups: it answers fast, but never forty at once. */
const FETCH_AT_ONCE = 8;

/**
 * Actors (FIL-I72-3): the most-seen cast of the catalog, each with a cached count of acted movies.
 * People with no count (or a stale one) are counted now, a few at a time, and kept; one that TMDB
 * will not answer is skipped. Nothing here fails the partida: with no key the cache alone serves.
 */
export const loadActorPool = async (minVotes: number, seed: string, now = new Date()): Promise<GrupoCandidate[]> => {
  const rows = await db
    .select({ tmdbPeople: catalog.tmdbPeople })
    .from(catalog)
    .where(and(eq(catalog.kind, "MOVIE"), gte(catalog.imdbVotes, minVotes)));
  const shortlist = actorsSeen(rows.map((row) => row.tmdbPeople));
  if (shortlist.length === 0) return [];
  const stored: StoredActor[] = await db
    .select()
    .from(grupoActors)
    .where(inArray(grupoActors.tmdbId, shortlist.map((person) => person.id)));
  const known = new Map(stored.map((actor) => [actor.tmdbId, actor]));
  const today = todayIso(now);
  const todo = actorsToFetch(shortlist, stored, seed, now);
  const counted = async (person: ActorSeen) => {
    try {
      const { person: found, credits } = await getTmdbPersonCredits(person.id);
      const actor: StoredActor = {
        tmdbId: person.id,
        name: found.name || person.name,
        profilePath: found.profilePath ?? person.profilePath,
        movieCount: countActedMovies(credits, today),
        fetchedAt: now,
      };
      await db
        .insert(grupoActors)
        .values(actor)
        .onConflictDoUpdate({ target: grupoActors.tmdbId, set: { name: actor.name, profilePath: actor.profilePath, movieCount: actor.movieCount, fetchedAt: now } });
      known.set(person.id, actor);
    } catch {
      // TMDB down or rate-limited for this one: whatever count is stored (even a stale one) keeps serving.
    }
  };
  for (let index = 0; index < todo.length; index += FETCH_AT_ONCE) {
    await Promise.all(todo.slice(index, index + FETCH_AT_ONCE).map(counted));
  }
  return shortlist.flatMap((person) => {
    const actor = known.get(person.id);
    return actor && actor.movieCount >= ACTOR_MIN_MOVIES && actor.profilePath ? [actorCandidate(actor)] : [];
  });
};
