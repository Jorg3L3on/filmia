"use client";

import { useState } from "react";
import { ListCardMenu } from "@/components/coverflow/ListCardMenu";
import type { CoverflowTitle } from "@/components/coverflow/types";
import { removeFromListWithUndo } from "@/lib/list-remove-toast";
import { toastPoster } from "@/lib/toast-alerts";

/**
 * List deck card menu (hold the hero or tap «⋯»): Ver ficha · Mover · Quitar de la lista.
 * Quitar is optimistic: hides the card, says so with «Deshacer», and restores it if the save fails.
 * Disabled (no handler, no sheet) without a `listId` — automatic lists can't be edited.
 */
export const useListCardMenu = ({
  listId,
  enabled,
  onHide,
  onRestore,
}: {
  listId?: string;
  enabled: boolean;
  onHide: (titleId: string) => void;
  onRestore: (titleId: string) => void;
}) => {
  const [menuTitle, setMenuTitle] = useState<CoverflowTitle | null>(null);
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

  return {
    openMenu: active ? setMenuTitle : undefined,
    menu: active ? (
      <ListCardMenu title={menuTitle} onClose={() => setMenuTitle(null)} onRemove={handleRemove} />
    ) : null,
  };
};
