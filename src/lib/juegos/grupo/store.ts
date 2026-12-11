import "server-only";
import { and, eq, gte, isNotNull } from "drizzle-orm";
import { catalog, db } from "@/db";
import { loadActorPool } from "@/lib/juegos/grupo/actor-pool";
import {
  buildChain,
  filmsPerCategory,
  GRUPO_CATEGORIES,
  GRUPO_FAME,
  type GrupoCandidate,
  type GrupoDecks,
  type GrupoSetup,
} from "@/lib/juegos/grupo/core";

/**
 * Mayor o menor en grupo on the server (FIL-I70-2): the decks of a new partida. Everything after
 * that runs in the host's browser; nothing is stored (no table). The decks carry every number:
 * there is nothing to win, and the shared screen never shows a hidden one before the answer.
 */

const COLUMNS = {
  id: catalog.id,
  name: catalog.name,
  originalName: catalog.originalName,
  year: catalog.year,
  posterPath: catalog.posterPath,
  posterAmbient: catalog.posterAmbient,
  imdbRating: catalog.imdbRating,
  imdbVotes: catalog.imdbVotes,
  runtimeMinutes: catalog.runtimeMinutes,
  revenueUsd: catalog.revenueUsd,
  awards: catalog.awards,
};

/** Every well-known movie with a poster; each category keeps the ones it has a number for. */
export const loadGrupoPool = (minVotes: number): Promise<GrupoCandidate[]> =>
  db
    .select(COLUMNS)
    .from(catalog)
    .where(and(eq(catalog.kind, "MOVIE"), isNotNull(catalog.posterPath), gte(catalog.imdbVotes, minVotes)));

export const buildGrupoDecks = async (
  setup: Pick<GrupoSetup, "categories" | "length" | "fame">,
  seed: string,
  load: (minVotes: number) => Promise<GrupoCandidate[]> = loadGrupoPool,
  loadActors: (minVotes: number, seed: string) => Promise<GrupoCandidate[]> = loadActorPool,
): Promise<GrupoDecks> => {
  const minVotes = GRUPO_FAME[setup.fame];
  const films = setup.categories.filter((category) => GRUPO_CATEGORIES[category].subject !== "person");
  const wantsActors = films.length < setup.categories.length;
  const [pool, actors] = await Promise.all([
    films.length > 0 ? load(minVotes) : Promise.resolve([]),
    wantsActors ? loadActors(minVotes, seed) : Promise.resolve([]),
  ]);
  const length = filmsPerCategory(setup.length);
  return Object.fromEntries(
    setup.categories.map((category) => [
      category,
      buildChain({ pool: GRUPO_CATEGORIES[category].subject === "person" ? actors : pool, category, seed, length, minVotes }),
    ]),
  );
};
