"use server";

import { setTitleRating } from "@/app/actions/titles";
import { FUTURE_DATE_ERROR, isFutureDiaryDate } from "@/lib/diary-date";
import { parseOptionalDate } from "@/lib/form-data";
import { publicErrorMessage } from "@/lib/public-error";
import { markTitleWatched } from "@/app/actions/watchlist";
import { upsertTitleFromTmdbForUser, type AddTitleFromTmdbInput } from "@/lib/add-title-from-tmdb";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { requireUserId } from "@/lib/session";

export type TitlePreviewActionResult = { ok: true; titleId: string } | { ok: false; error: string };

type TmdbSnapshot = Pick<AddTitleFromTmdbInput, "tmdbId" | "kind" | "name" | "originalName" | "year" | "posterPath">;

const failure = (caught: unknown): TitlePreviewActionResult => ({
  ok: false,
  error: publicErrorMessage(caught, "No se pudo guardar."),
});

/**
 * «Vi esto» from a ficha preview (FIL-I8): the Title is born watched on the
 * sheet's day, then the sheet's nota, reseña and «Dónde la vi» land on it.
 * Never a Title without state: it exists only once the viewing is saved.
 */
export const markTmdbTitleWatched = async (
  snapshot: TmdbSnapshot,
  formData: FormData,
): Promise<TitlePreviewActionResult> => {
  const userId = await requireUserId();
  try {
    const watchedAt = formData.get("watchedAt");
    // Before the Title is created: a refused day must not leave one behind.
    if (isFutureDiaryDate(parseOptionalDate(watchedAt))) {
      return { ok: false, error: FUTURE_DATE_ERROR };
    }
    const added = await upsertTitleFromTmdbForUser(userId, {
      ...snapshot,
      destination: "watched",
      watchedAt: typeof watchedAt === "string" ? watchedAt : null,
    });
    if (!added.ok) {
      return added;
    }
    await markTitleWatched(added.titleId, formData);
    refreshAfterSave();
    return { ok: true, titleId: added.titleId };
  } catch (caught) {
    return failure(caught);
  }
};

/** «Nota» from a ficha preview: the Title is born with the score. */
export const rateTmdbTitle = async (
  snapshot: TmdbSnapshot,
  formData: FormData,
): Promise<TitlePreviewActionResult> => {
  const userId = await requireUserId();
  try {
    const added = await upsertTitleFromTmdbForUser(userId, snapshot);
    if (!added.ok) {
      return added;
    }
    await setTitleRating(added.titleId, formData);
    refreshAfterSave();
    return { ok: true, titleId: added.titleId };
  } catch (caught) {
    return failure(caught);
  }
};
