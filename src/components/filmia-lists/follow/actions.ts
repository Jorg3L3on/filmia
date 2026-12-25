"use server";

import { followFilmiaList, unfollowFilmiaList } from "@/lib/filmia-lists/follow";
import { getFilmiaListBySlug } from "@/lib/filmia-lists/store";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { requireUserId } from "@/lib/session";

export type FilmiaFollowResult = { ok: true; following: boolean } | { ok: false; error: string };

/** FIL-I82-3 · «Seguir» / «Dejar de seguir» on a published Filmia list. */
export const setFilmiaListFollow = async (slug: unknown, follow: unknown): Promise<FilmiaFollowResult> => {
  const userId = await requireUserId();
  if (typeof slug !== "string" || !slug || typeof follow !== "boolean") return { ok: false, error: "No encontramos esa lista." };
  const list = await getFilmiaListBySlug(slug);
  if (!list) return { ok: false, error: "No encontramos esa lista." };
  if (follow) await followFilmiaList(userId, list.id);
  else await unfollowFilmiaList(userId, list.id);
  refreshAfterSave();
  return { ok: true, following: follow };
};
