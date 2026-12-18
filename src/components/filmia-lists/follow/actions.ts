"use server";

import { revalidatePath } from "next/cache";
import { filmiaListHref } from "@/lib/filmia-lists/core";
import { followFilmiaList, unfollowFilmiaList } from "@/lib/filmia-lists/follow";
import { getFilmiaListBySlug } from "@/lib/filmia-lists/store";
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
  revalidatePath(filmiaListHref(list.slug));
  revalidatePath("/listas");
  revalidatePath("/listas/filmia");
  return { ok: true, following: follow };
};
