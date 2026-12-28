import { moveTitleToList, undoMoveToList } from "@/app/actions/lists";
import { answerOr } from "@/lib/action-answer";
import { showToast } from "@/lib/toast";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";

type MoveToList = {
  fromListId: string;
  toListId: string;
  titleId: string;
  name: string;
  poster?: string;
  /** Take the title off the screen, and put it back. Both may run after the screen is gone. */
  hide: () => void;
  show: () => void;
};

/** «Mover a otra lista» (FIL-152): the title leaves at once; the notice waits for the save and offers «Deshacer». */
export const moveToListWithUndo = async (options: MoveToList): Promise<void> => {
  const { fromListId, toListId, titleId, name, poster, hide, show } = options;
  hide();
  const moved = await answerOr(
    () => moveTitleToList(fromListId, titleId, toListId),
    (error) => ({ ok: false as const, error }),
  );
  if (!moved.ok) {
    show();
    showActionError({ title: "No se pudo mover", description: moved.error, poster, retry: () => moveToListWithUndo(options) });
    return;
  }
  const { undo, added, listName } = moved;
  const undoIt = async (token: string) => {
    show();
    const back = await answerOr(
      () => undoMoveToList(token, titleId, added ? toListId : null),
      (error) => ({ ok: false as const, error }),
    );
    if (back.ok) {
      showToast({ title: "De vuelta en la lista", description: name, poster });
      return;
    }
    hide();
    showActionError({ title: TOAST_COPY.couldNotUndo, description: back.error, poster, retry: () => undoIt(token) });
  };
  showToast({
    title: `Movida a ${listName}`,
    description: name,
    poster,
    action: undo ? { label: "Deshacer", onClick: () => void undoIt(undo) } : undefined,
  });
};
