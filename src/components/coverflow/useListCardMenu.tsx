"use client";

import { useState } from "react";
import { ListCardMenu } from "@/components/coverflow/ListCardMenu";
import type { CoverflowTitle } from "@/components/coverflow/types";
import { MoveToListSheet } from "@/components/lists/MoveToListSheet";
import type { MoveList } from "@/components/watchlist/types";
import { moveToListWithUndo } from "@/lib/list-move-toast";
import { removeFromListWithUndo } from "@/lib/list-remove-toast";
import { toastPoster } from "@/lib/toast-alerts";

const NO_LISTS: readonly MoveList[] = [];

/**
 * List deck card menu (hold the hero or tap «⋯»): Ver ficha · Mover · Quitar de la lista.
 * Quitar is optimistic: hides the card, says so with «Deshacer», and restores it if the save fails.
 * Disabled (no handler, no sheet) without a `listId` — automatic lists can't be edited.
 */
export const useListCardMenu = ({
  listId,
  moveLists = NO_LISTS,
  enabled,
  onHide,
  onRestore,
}: {
  listId?: string;
  /** Where «Mover a otra lista» can take a title. */
  moveLists?: readonly MoveList[];
  enabled: boolean;
  onHide: (titleId: string) => void;
  onRestore: (titleId: string) => void;
}) => {
  const [menuTitle, setMenuTitle] = useState<CoverflowTitle | null>(null);
  const [moveTitle, setMoveTitle] = useState<CoverflowTitle | null>(null);
  const active = enabled && Boolean(listId);

  const handleRemove = (title: CoverflowTitle) => {
    if (!listId) {
      return;
    }
    setMenuTitle(null);
    void removeFromListWithUndo({
      listId,
      titleId: title.id,
      name: title.name,
      poster: toastPoster(title.posterPath),
      hide: () => onHide(title.id),
      show: () => onRestore(title.id),
    });
  };

  const handleMove = (title: CoverflowTitle, list: MoveList) => {
    if (!listId) {
      return;
    }
    setMoveTitle(null);
    void moveToListWithUndo({
      fromListId: listId,
      toListId: list.id,
      titleId: title.id,
      name: title.name,
      poster: toastPoster(title.posterPath),
      hide: () => onHide(title.id),
      show: () => onRestore(title.id),
    });
  };

  return {
    openMenu: active ? setMenuTitle : undefined,
    menu: active ? (
      <>
        <ListCardMenu
          title={menuTitle}
          onClose={() => setMenuTitle(null)}
          onMove={(title) => {
            setMenuTitle(null);
            setMoveTitle(title);
          }}
          onRemove={handleRemove}
        />
        <MoveToListSheet title={moveTitle} from="esta lista" lists={moveLists} onClose={() => setMoveTitle(null)} onPick={handleMove} />
      </>
    ) : null,
  };
};
