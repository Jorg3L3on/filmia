"use server";

import { createId } from "@paralleldrive/cuid2";
import { and, eq } from "drizzle-orm";
import { catalog, db } from "@/db";
import { upsertTitleFromTmdbForUser } from "@/lib/add-title-from-tmdb";
import {
  GRUPO_CATEGORY_IDS,
  canStartMode,
  GRUPO_MAX_PLAYERS,
  isGrupoCategory,
  isGrupoMode,
  isGrupoFame,
  isGrupoLength,
  isGrupoTimer,
  settleCritters,
  settleMemory,
  settleTeams,
  splitNames,
  startPartida,
  type GrupoState,
} from "@/lib/juegos/grupo/core";
import { buildGrupoDecks } from "@/lib/juegos/grupo/store";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { requireUserId } from "@/lib/session";

export type GrupoStartOutcome = { ok: true; state: GrupoState } | { ok: false; error: string };

/** A new partida (FIL-I70-2): checks the setup, deals the decks and returns the first state. */
export const startGrupoPartida = async (input: {
  names: unknown;
  categories: unknown;
  length: unknown;
  fame: unknown;
  mode?: unknown;
  teams?: unknown;
  /** Seconds per play; 0 is «Sin tiempo». Missing or unknown keeps the default. */
  timer?: unknown;
  /** Each name's monstruito, in the order of `names` (FIL-I96). */
  critters?: unknown;
  /** What the last partidas showed (FIL-101); kept in the browser, malformed entries are ignored. */
  memory?: unknown;
}): Promise<GrupoStartOutcome> => {
  await requireUserId();
  const names = Array.isArray(input.names)
    ? splitNames(input.names.filter((name): name is string => typeof name === "string").join("\n")).slice(0, GRUPO_MAX_PLAYERS)
    : [];
  const categories = Array.isArray(input.categories)
    ? GRUPO_CATEGORY_IDS.filter((category) => (input.categories as unknown[]).includes(category))
    : [];
  if (names.length === 0) return { ok: false, error: "Agrega al menos un nombre." };
  if (categories.length === 0 || !categories.every(isGrupoCategory)) return { ok: false, error: "Elige al menos una categoría." };
  if (!isGrupoLength(input.length) || !isGrupoFame(input.fame)) return { ok: false, error: "Revisa la partida." };
  const mode = input.mode === undefined ? "clasico" : input.mode;
  if (!isGrupoMode(mode)) return { ok: false, error: "Revisa la partida." };
  if (!canStartMode(mode, names.length)) return { ok: false, error: "Para jugar por equipos hacen falta al menos dos personas." };
  // Teams arrive in the order of the names as typed; names dropped as duplicates drop theirs too.
  const typed = Array.isArray(input.names) ? input.names : [];
  const typedTeams = Array.isArray(input.teams) ? input.teams : [];
  const teams =
    mode === "equipos"
      ? settleTeams(
          names.length,
          names.map((name) => typedTeams[typed.findIndex((each) => typeof each === "string" && splitNames(each)[0] === name)]),
        )
      : undefined;
  const typedCritters = Array.isArray(input.critters) ? input.critters : [];
  const critters = settleCritters(
    names.length,
    names.map((name) => typedCritters[typed.findIndex((each) => typeof each === "string" && splitNames(each)[0] === name)]),
  );
  const id = createId();
  try {
    const setup = { names, categories, length: input.length, fame: input.fame, mode, teams, critters, timer: isGrupoTimer(input.timer) ? input.timer : undefined };
    const decks = await buildGrupoDecks(setup, id, settleMemory(input.memory));
    return { ok: true, state: startPartida({ id, setup, decks }) };
  } catch {
    return { ok: false, error: "No pudimos armar la partida. Intenta de nuevo." };
  }
};

/** «Las películas de la noche»: one to Quiero ver. */
export const saveGrupoFilm = async (catalogId: unknown): Promise<{ ok: true } | { ok: false; error: string }> => {
  const userId = await requireUserId();
  if (typeof catalogId !== "string" || catalogId.length > 64) return { ok: false, error: "Película no válida." };
  const film = await db.query.catalog.findFirst({ where: and(eq(catalog.id, catalogId), eq(catalog.kind, "MOVIE")) });
  if (!film) return { ok: false, error: "No encontramos esa película." };
  const result = await upsertTitleFromTmdbForUser(userId, {
    tmdbId: film.tmdbId,
    kind: film.kind,
    name: film.name,
    originalName: film.originalName,
    year: film.year,
    posterPath: film.posterPath,
    destination: "watchlist",
  });
  if (!result.ok) return { ok: false, error: result.error };
  refreshAfterSave();
  return { ok: true };
};
