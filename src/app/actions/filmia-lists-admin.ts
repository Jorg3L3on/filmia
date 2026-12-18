"use server";

import { revalidatePath } from "next/cache";
import { FILMIA_LISTS_ADMIN_HREF, FILMIA_LISTS_HREF, filmiaListHref, type FilmiaListSource } from "@/lib/filmia-lists/core";
import {
  saveFilmiaListAsAdmin,
  searchFilmiaListTitlesAsAdmin,
  setFilmiaListPublishedAsAdmin,
  type FilmiaListAdminResult,
  type FilmiaListSearchHit,
} from "@/lib/filmia-lists/admin";
import { getLiveSessionUser } from "@/lib/session";

const cut = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

const refresh = (result: FilmiaListAdminResult) => {
  if (result.ok) {
    revalidatePath(FILMIA_LISTS_ADMIN_HREF);
    revalidatePath("/listas");
    revalidatePath(FILMIA_LISTS_HREF);
    revalidatePath(filmiaListHref(result.slug));
  }
  return result;
};

export type FilmiaListEditorInput = {
  id?: string | null;
  name: string;
  description?: string | null;
  source: FilmiaListSource;
  saidBy?: string | null;
  sourceName?: string | null;
  sourceUrl?: string | null;
  year?: number | null;
  catalogIds: string[];
  /** Titles still «por confirmar» from Claude's draft (FIL-I82-5). */
  pendingCatalogIds?: string[];
};

/** /admin/listas-filmia (FIL-I82-4): save a list and its titles in order. Admin only. */
export const saveFilmiaListAction = async (input: FilmiaListEditorInput) => {
  const year = Number(input.year);
  return refresh(
    await saveFilmiaListAsAdmin(await getLiveSessionUser(), {
      id: cut(input.id, 80) || null,
      name: cut(input.name, 120),
      description: cut(input.description, 400) || null,
      source: input.source === "DIJO" ? "DIJO" : "SELECCION",
      saidBy: cut(input.saidBy, 120) || null,
      sourceName: cut(input.sourceName, 120) || null,
      sourceUrl: cut(input.sourceUrl, 500) || null,
      year: Number.isInteger(year) && year > 1880 && year < 2200 ? year : null,
      catalogIds: Array.isArray(input.catalogIds) ? input.catalogIds.slice(0, 200).map((id) => cut(id, 80)).filter(Boolean) : [],
      pendingIds: Array.isArray(input.pendingCatalogIds) ? input.pendingCatalogIds.slice(0, 200).map((id) => cut(id, 80)).filter(Boolean) : [],
    }),
  );
};

/** Publish (shows it in Listas) or unpublish (back to a draft). Admin only. */
export const setFilmiaListPublishedAction = async (id: string, published: boolean) =>
  refresh(await setFilmiaListPublishedAsAdmin(await getLiveSessionUser(), cut(id, 80), published === true));

/** Titles in Filmia's catalog that match the words. Admin only; empty for everyone else. */
export const searchFilmiaListTitlesAction = async (query: string): Promise<FilmiaListSearchHit[]> =>
  searchFilmiaListTitlesAsAdmin(await getLiveSessionUser(), cut(query, 120));
