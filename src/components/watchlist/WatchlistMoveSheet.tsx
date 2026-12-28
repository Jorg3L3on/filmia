"use client";

import Link from "next/link";
import { useId } from "react";
import { MenuDisc, menuRowClass, MenuRowText } from "@/components/lists/MenuRow";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { ListIcon } from "@/components/watchlist/icons";
import type { FichaView, MoveList } from "@/components/watchlist/types";
import { buttonClass } from "@/lib/ui";

type WatchlistMoveSheetProps = {
  ficha: FichaView | null;
  lists: readonly MoveList[];
  onClose: () => void;
  onPick: (ficha: FichaView, list: MoveList) => void;
};

/** «Mover a una lista» (FIL-150): one tap takes the title out of Quiero ver and into that list. */
export const WatchlistMoveSheet = ({ ficha, lists, onClose, onPick }: WatchlistMoveSheetProps) => {
  const headingId = useId();
  return (
    <Sheet open={Boolean(ficha)} onClose={onClose} labelledBy={headingId} overlayLabel="Cerrar listas" align="bottom" dragDismiss portal>
      {ficha ? (
        <>
          <div className="flex shrink-0 flex-col items-center px-5 pt-3">
            <SheetHandle />
            <h2 id={headingId} className="w-full font-serif text-2xl text-paper">
              Mover a una lista
            </h2>
            <p className="w-full text-sm text-fog">
              {lists.length > 0 ? `${ficha.name} sale de Quiero ver y pasa a la que elijas.` : "Aún no tienes otra lista."}
            </p>
          </div>
          <div className="min-h-0 space-y-0.5 overflow-y-auto px-3 pb-2 pt-3" data-no-sheet-drag>
            {lists.map((list) => (
              <button key={list.id} type="button" onClick={() => onPick(ficha, list)} className={menuRowClass}>
                <MenuDisc><ListIcon /></MenuDisc>
                <MenuRowText title={list.name} />
              </button>
            ))}
            {lists.length === 0 ? (
              <Link href="/listas" onClick={onClose} className={buttonClass({ variant: "secondary", size: "lg", className: "mx-2 mb-2 flex" })}>
                Ir a Listas
              </Link>
            ) : null}
          </div>
        </>
      ) : null}
    </Sheet>
  );
};
