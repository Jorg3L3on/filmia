"use client";

import { moveListItem, reorderList } from "@/app/actions/lists";
import { markNotTonight, pinTonight } from "@/app/actions/tonight";
import {
  moveToListFromWatchlist,
  moveWatchlistItemToTop,
  removeFromWatchlist,
  restoreToWatchlist,
  undoMarkWatched,
  undoMoveFromWatchlist,
  updateWatchlistNote,
} from "@/app/actions/watchlist";
import type { FichaView, MoveList } from "@/components/watchlist/types";
import { flyPosterToProfile, pulseNav } from "@/lib/fly-to-nav";
import { tmdbPosterUrl } from "@/lib/tmdb-images";
import { startWatchedUndo } from "@/lib/alert-retry";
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
  const save = async (action: () => Promise<unknown>, failed: string, done?: { title: string; ficha: FichaView; description: string }) => {
    const poster = toastPoster(done?.ficha.posterPath);
    try {
      await action();
    } catch (caught) {
      showActionError({ title: failed, description: actionErrorMessage(caught), poster });
      throw caught;
    }
    if (done) {
      showToast({ title: done.title, description: done.description, poster });
    }
  };

  /**
   * Takes the title off the list at once; when it is saved, the toast offers «Deshacer», and when it
   * is not, the title is back and the toast says why, with «Reintentar».
   */
  const takeOff = (
    ficha: FichaView,
    send: () => Promise<{ title: string; undo: (() => Promise<{ ok: true } | { ok: false; error: string }>) | null }>,
    failed: string,
  ) => {
    const poster = toastPoster(ficha.posterPath);
    const undoIt = (undo: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
      run(order, async () => {
        try {
          const back = await undo();
          if (!back.ok) throw new Error(back.error);
        } catch (caught) {
          showToast({
            title: TOAST_COPY.couldNotUndo,
            description: actionErrorMessage(caught),
            variant: "error",
            poster,
            action: { label: TOAST_COPY.retry, onClick: () => undoIt(undo) },
          });
          throw caught;
        }
        showToast({ title: "De vuelta en Quiero ver", description: ficha.name, poster });
      });

    run(
      order.filter((id) => id !== ficha.id),
      async () => {
        try {
          const { title, undo } = await send();
          showToast({
            title,
            description: ficha.name,
            poster,
            action: undo ? { label: "Deshacer", onClick: () => undoIt(undo) } : undefined,
          });
        } catch (caught) {
          showToast({
            title: failed,
            description: actionErrorMessage(caught),
            variant: "error",
            poster,
            action: { label: TOAST_COPY.retry, onClick: () => takeOff(ficha, send, failed) },
          });
          throw caught;
        }
      },
    );
  };

  const remove = (ficha: FichaView) =>
    takeOff(
      ficha,
      async () => {
        const { undo } = await removeFromWatchlist(ficha.id);
        return { title: TOAST_COPY.removedWatchlist, undo: undo ? () => restoreToWatchlist(undo) : null };
      },
      TOAST_COPY.couldNotRemove,
    );

  const moveToList = (ficha: FichaView, list: MoveList) =>
    takeOff(
      ficha,
      async () => {
        const moved = await moveToListFromWatchlist(ficha.id, list.id);
        if (!moved.ok) throw new Error(moved.error);
        const { undo, added, listName } = moved;
        return {
          title: `Movida a ${listName}`,
          undo: undo ? () => undoMoveFromWatchlist(undo, ficha.id, added ? list.id : null) : null,
        };
      },
      "No se pudo mover",
    );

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

  /** «Esta noche» and «Ahora no»: why it was not saved, and «Reintentar» that does the same tap again. */
  const pickFailed = (caught: unknown, poster: ReturnType<typeof toastPoster>, again: () => void) => {
    showToast({
      title: TOAST_COPY.couldNotSave,
      description: actionErrorMessage(caught),
      variant: "error",
      poster,
      action: { label: TOAST_COPY.retry, onClick: again },
    });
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
      (caught: unknown) => {
        setSnoozedUntil(ficha.id, null);
        pickFailed(caught, poster, () => notTonight(ficha));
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
      (caught: unknown) => {
        setPinnedId(null);
        pickFailed(caught, poster, () => tonight(ficha));
      },
    );
  };

  /** The top is the one of Mi orden, whatever filter or order is on screen. */
  const moveToTop = (ficha: FichaView) => {
    if (order[0] === ficha.id) {
      return;
    }
    run([ficha.id, ...order.filter((id) => id !== ficha.id)], () =>
      save(() => moveWatchlistItemToTop(ficha.id), TOAST_COPY.couldNotSave, {
        title: TOAST_COPY.movedFirst,
        ficha,
        description: `${ficha.name} es la #1 de Mi orden.`,
      }),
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

  return { remove, moveToList, onWatchedSaved, onWatchedError, notTonight, tonight, moveToTop, saveNote, move, reorder };
};
