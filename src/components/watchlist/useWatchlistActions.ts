"use client";

import { moveListItem, reorderList } from "@/app/actions/lists";
import { markNotTonight, pinTonight } from "@/app/actions/tonight";
import {
  moveWatchlistItemToTop,
  removeFromWatchlist,
  undoMarkWatched,
  updateWatchlistNote,
} from "@/app/actions/watchlist";
import type { FichaView } from "@/components/watchlist/types";
import { flyPosterToProfile, pulseNav } from "@/lib/fly-to-nav";
import { tmdbPosterUrl } from "@/lib/tmdb-images";
import { reportPickFailure, startWatchedUndo } from "@/lib/alert-retry";
import { actionErrorMessage } from "@/lib/action-answer";
import { isGone } from "@/lib/action-gone";
import type { QueuePlace } from "@/lib/queue-place";
import { showToast } from "@/lib/toast";
import { showActionError, TOAST_COPY, toastPoster } from "@/lib/toast-alerts";
import { NOT_TONIGHT_DAYS } from "@/lib/tonight/score";
import { swapAdjacentIds } from "@/lib/use-optimistic-action";
import { showDiaryToast } from "@/lib/quick-rate-toast";

/** The VISTO stamp shows this long before the poster flies to Perfil (same as the deck). */
export const STAMP_MS = 520;

type UseWatchlistActionsArgs = {
  listId: string;
  order: string[];
  visibleIds: string[];
  hiddenInOrder: string[];
  run: (next: string[], action: () => Promise<unknown>) => void;
  hide: (id: string) => void;
  restore: (id: string) => void;
  setStampedId: (id: string | null) => void;
  setPinnedId: (id: string | null) => void;
  setSnoozedUntil: (id: string, until: Date | null) => void;
  setNote: (id: string, note: string | null) => void;
  later: (fn: () => void, ms: number) => void;
};

const posterElement = (id: string) =>
  document.querySelector<HTMLElement>(`[data-ficha-poster="${id}"]`);

/** Every mutation of the cartelera, with its optimistic update and toast. */
export const useWatchlistActions = ({
  listId,
  order,
  visibleIds,
  hiddenInOrder,
  run,
  hide,
  restore,
  setStampedId,
  setPinnedId,
  setSnoozedUntil,
  setNote,
  later,
}: UseWatchlistActionsArgs) => {
  /** The row moves at once; the toast waits for the save and says what really happened, where the eye is. */
  const save = async (action: () => Promise<unknown>, failed: string, done?: { title: string; ficha: FichaView }) => {
    const poster = toastPoster(done?.ficha.posterPath);
    try {
      await action();
    } catch (caught) {
      showActionError({ title: failed, description: actionErrorMessage(caught), poster });
      throw caught;
    }
    if (done) {
      showToast({ title: done.title, description: done.ficha.name, poster });
    }
  };

  const remove = (ficha: FichaView) => {
    hide(ficha.id);
    run(
      order.filter((id) => id !== ficha.id),
      async () => {
        try {
          await save(() => removeFromWatchlist(ficha.id), TOAST_COPY.couldNotRemove, {
            title: TOAST_COPY.removedWatchlist,
            ficha,
          });
        } catch (caught) {
          restore(ficha.id);
          throw caught;
        }
      },
    );
  };

  /** `MarkWatchedSheet` already saved: stamp, fly to Perfil, offer Deshacer. */
  const onWatchedSaved = (ficha: FichaView, rating: number | null, place: QueuePlace | null) => {
    setStampedId(ficha.id);
    later(() => {
      setStampedId(null);
      hide(ficha.id);
      void flyPosterToProfile(posterElement(ficha.id), tmdbPosterUrl(ficha.posterPath, "w185"));
      const poster = toastPoster(ficha.posterPath);
      showDiaryToast({
        titleId: ficha.id,
        description: ficha.name,
        poster,
        rated: rating != null,
        onUndo: () => {
          startWatchedUndo({
            apply: () => restore(ficha.id),
            revert: () => hide(ficha.id),
            undo: () => undoMarkWatched(ficha.id, place),
            poster,
            description: ficha.name,
          });
        },
      });
    }, STAMP_MS);
  };

  const onWatchedError = (ficha: FichaView) => {
    setStampedId(null);
    restore(ficha.id);
  };

  const notTonight = (ficha: FichaView) => {
    const until = new Date(Date.now() + NOT_TONIGHT_DAYS * 24 * 60 * 60 * 1000);
    const poster = toastPoster(ficha.posterPath);
    setSnoozedUntil(ficha.id, until);
    void markNotTonight(ficha.id, "quiero-ver").then(
      () =>
        showToast({
          title: TOAST_COPY.notTonight,
          description: `${ficha.name} vuelve a Inicio en dos semanas.`,
          poster,
        }),
      () => {
        setSnoozedUntil(ficha.id, null);
        reportPickFailure(poster);
      },
    );
  };

  const tonight = (ficha: FichaView) => {
    const poster = toastPoster(ficha.posterPath);
    if (ficha.pinned) {
      showToast({ title: TOAST_COPY.choiceConfirmed, description: ficha.name, poster });
      return;
    }
    setPinnedId(ficha.id);
    void pinTonight(ficha.id).then(
      () => {
        showToast({
          title: TOAST_COPY.reservedTonight,
          description: `${ficha.name} aparece primera en Inicio.`,
          poster,
        });
        pulseNav("today");
      },
      () => {
        setPinnedId(null);
        reportPickFailure(poster);
      },
    );
  };

  const moveToTop = (ficha: FichaView) => {
    if (visibleIds[0] === ficha.id) {
      return;
    }
    const nextVisible = [ficha.id, ...visibleIds.filter((id) => id !== ficha.id)];
    run([...nextVisible, ...hiddenInOrder], () =>
      save(() => moveWatchlistItemToTop(ficha.id), TOAST_COPY.couldNotSave, { title: TOAST_COPY.movedFirst, ficha }),
    );
  };

  /** The note's sheet stays open, with what was written, until this answers. A message means it was not saved. */
  const saveNote = async (ficha: FichaView, note: string): Promise<string | null> => {
    const next = note.trim() || null;
    const formData = new FormData();
    formData.set("queueNote", next ?? "");
    const poster = toastPoster(ficha.posterPath);
    try {
      const result = await updateWatchlistNote(ficha.id, formData);
      if (isGone(result)) {
        showToast({ title: result.error, description: ficha.name, poster, variant: "info" });
        return null;
      }
    } catch (caught) {
      return actionErrorMessage(caught, "No se pudo guardar la nota.");
    }
    setNote(ficha.id, next);
    showToast({ title: next ? TOAST_COPY.noteSaved : TOAST_COPY.noteRemoved, description: ficha.name, poster });
    return null;
  };

  const move = (titleId: string, direction: "up" | "down") => {
    const nextVisible = swapAdjacentIds(visibleIds, titleId, direction);
    const index = visibleIds.indexOf(titleId);
    const neighbor = visibleIds[direction === "up" ? index - 1 : index + 1];
    run([...nextVisible, ...hiddenInOrder], () =>
      save(() => moveListItem(listId, titleId, direction, neighbor), TOAST_COPY.couldNotSave),
    );
  };

  const reorder = (nextVisible: string[]) => {
    run([...nextVisible, ...hiddenInOrder], () => save(() => reorderList(listId, nextVisible), TOAST_COPY.couldNotSave));
  };

  return { remove, onWatchedSaved, onWatchedError, notTonight, tonight, moveToTop, saveNote, move, reorder };
};
