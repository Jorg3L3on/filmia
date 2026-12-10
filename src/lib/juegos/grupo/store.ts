import "server-only";
import { and, eq, gte, isNotNull } from "drizzle-orm";
import { catalog, db } from "@/db";
import {
  buildChain,
  filmsPerCategory,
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
  budgetUsd: catalog.budgetUsd,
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
): Promise<GrupoDecks> => {
  const minVotes = GRUPO_FAME[setup.fame];
  const pool = await load(minVotes);
  const length = filmsPerCategory(setup.length);
  return Object.fromEntries(
    setup.categories.map((category) => [category, buildChain({ pool, category, seed, length, minVotes })]),
  );
};
