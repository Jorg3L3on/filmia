"use client";

import { useState } from "react";
import { clearTitleWatched, restoreTitleWatched } from "@/app/actions/watchlist";
import { actionErrorMessage } from "@/lib/action-answer";
import { toDateInput } from "@/lib/dates";
import { showDiaryRemovedToast } from "@/lib/diary-undo";
import { retryAfterRevert, showActionError, TOAST_COPY, toastPoster } from "@/lib/toast-alerts";

/**
 * «Quitar del diario» on the ficha, shared by «Tu función» (films) and «Mi registro» (series): the
 * block goes at once, the toast offers Deshacer, and a failed save brings the block back.
 */
export const useDiaryRemoval = ({
  titleId,
  watchedAt,
  undated,
  posterPath,
}: {
  titleId: string;
  watchedAt: Date | string;
  undated: boolean;
  posterPath: string | null;
}) => {
  const [hidden, setHidden] = useState(false);
  const poster = toastPoster(posterPath);

  const remove = () => {
    const isoDate = toDateInput(watchedAt);
    const offerUndo = (clear: Promise<unknown>) =>
      showDiaryRemovedToast({
        clear,
        restore: () => restoreTitleWatched(titleId, isoDate, undated),
        onUndo: () => setHidden(false),
        onUndoFailed: () => setHidden(true),
        poster,
      });
    setHidden(true);
    const clear = clearTitleWatched(titleId);
    offerUndo(clear);
    void clear.catch((caught) => {
      setHidden(false);
      showActionError({
        title: TOAST_COPY.couldNotRemove,
        description: actionErrorMessage(caught, "No se pudo quitar."),
        poster,
        retry: async () => {
          await retryAfterRevert(
            () => setHidden(true),
            () => setHidden(false),
            () => clearTitleWatched(titleId),
          );
          offerUndo(Promise.resolve());
        },
      });
    });
  };

  return { hidden, remove };
};
