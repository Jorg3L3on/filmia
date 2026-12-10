"use server";

import { createId } from "@paralleldrive/cuid2";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { catalog, db } from "@/db";
import { upsertTitleFromTmdbForUser } from "@/lib/add-title-from-tmdb";
import {
  GRUPO_CATEGORY_IDS,
  GRUPO_MAX_PLAYERS,
  isGrupoCategory,
  isGrupoFame,
  isGrupoLength,
  splitNames,
  startPartida,
  type GrupoState,
} from "@/lib/juegos/grupo/core";
import { buildGrupoDecks } from "@/lib/juegos/grupo/store";
import { requireUserId } from "@/lib/session";

export type GrupoStartOutcome = { ok: true; state: GrupoState } | { ok: false; error: string };

/** A new partida (FIL-I70-2): checks the setup, deals the decks and returns the first state. */
export const startGrupoPartida = async (input: {
  names: unknown;
  categories: unknown;
  length: unknown;
  fame: unknown;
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
  const id = createId();
  try {
    const setup = { names, categories, length: input.length, fame: input.fame };
    const decks = await buildGrupoDecks(setup, id);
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
  revalidatePath("/quiero-ver");
  return { ok: true };
};
