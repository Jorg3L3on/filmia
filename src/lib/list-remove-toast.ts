import { removeTitleFromList, restoreTitleToList } from "@/app/actions/lists";
import { answerOr } from "@/lib/action-answer";
import { showToast } from "@/lib/toast";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";

type RemoveFromList = {
  listId: string;
  titleId: string;
  name: string;
  poster?: string;
  /** Take the title off the screen, and put it back. Both may run after the screen is gone. */
  hide: () => void;
  show: () => void;
  /** Runs when the title could not be taken off, before the error toast. */
  onError?: (caught: unknown) => void;
};

/**
 * «Quitar de la lista» with «Deshacer» (FIL-146), for the deck's menu and for «Agregar título». The
 * undo lives in the toast: removing the last title swaps the page for the empty list.
 */
export const removeFromListWithUndo = async (options: RemoveFromList): Promise<void> => {
  const { listId, titleId, name, poster, hide, show, onError } = options;
  hide();
  const removal = removeTitleFromList(listId, titleId);
  const undo = async () => {
    // The tap can come before the answer: the place to go back to is in it.
    const removed = await removal.catch(() => null);
    if (!removed?.undo) {
      return;
    }
    const token = removed.undo;
    show();
    const result = await answerOr(() => restoreTitleToList(token), (error) => ({ ok: false as const, error }));
    if (result.ok) {
      showToast({ title: "De vuelta en la lista", description: name, poster });
      return;
    }
    hide();
    showActionError({ title: TOAST_COPY.couldNotUndo, description: result.error, poster, retry: undo });
  };
  showToast({
    title: TOAST_COPY.removedList,
    description: name,
    poster,
    action: { label: "Deshacer", onClick: () => void undo() },
  });
  try {
    await removal;
  } catch (caught) {
    show();
    onError?.(caught);
    showActionError({ title: TOAST_COPY.couldNotRemove, poster, retry: () => removeFromListWithUndo(options) });
  }
};
