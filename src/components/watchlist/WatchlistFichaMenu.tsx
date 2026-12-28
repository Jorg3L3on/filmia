"use client";

import Link from "next/link";
import { useId } from "react";
import { MenuDisc, menuRowClass, MenuRowText } from "@/components/lists/MenuRow";
import { PosterImage } from "@/components/PosterImage";
import { Sheet, SheetHandle } from "@/components/Sheet";
import {
  ClockIcon,
  FichaIcon,
  ListIcon,
  MoonIcon,
  PenIcon,
  TrashIcon,
  UpIcon,
} from "@/components/watchlist/icons";
import type { FichaView } from "@/components/watchlist/types";
import { useStrayClickGuard } from "@/components/watchlist/useStrayClickGuard";

type MenuActions = {
  onClose: () => void;
  onTonight: (ficha: FichaView) => void;
  onMoveToTop: (ficha: FichaView) => void;
  onNote: (ficha: FichaView) => void;
  onMove: (ficha: FichaView) => void;
  onNotTonight: (ficha: FichaView) => void;
  onRemove: (ficha: FichaView) => void;
};

/** Mantén pulsada una ficha (o ⋯): ficha · esta noche · subir · anotar · mover · ahora no · quitar. */
export const WatchlistFichaMenu = ({ ficha, ...actions }: MenuActions & { ficha: FichaView | null }) => {
  const headingId = useId();
  return (
    <Sheet
      open={Boolean(ficha)}
      onClose={actions.onClose}
      labelledBy={headingId}
      overlayLabel="Cerrar acciones"
      align="bottom"
      dragDismiss
      portal
    >
      {ficha ? <MenuBody ficha={ficha} headingId={headingId} {...actions} /> : null}
    </Sheet>
  );
};

const MenuBody = ({
  ficha,
  headingId,
  onClose,
  onTonight,
  onMoveToTop,
  onNote,
  onMove,
  onNotTonight,
  onRemove,
}: MenuActions & { ficha: FichaView; headingId: string }) => {
  const dropStrayClick = useStrayClickGuard();
  return (
    <div className="qv-no-callout flex min-h-0 flex-col" onClickCapture={dropStrayClick}>
      <div className="flex shrink-0 flex-col items-center px-5 pt-3">
        <SheetHandle />
        <div className="flex w-full items-center gap-3">
          <div className="w-10 shrink-0">
            <PosterImage name={ficha.name} posterPath={ficha.posterPath} sizes="40px" tmdbSize="w185" className="rounded-md" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="line-clamp-2 font-serif text-xl leading-tight text-paper">
              {ficha.name}
            </h2>
            <p className="truncate text-sm text-fog">
              {ficha.meta} · #{ficha.rank} en tu lista
            </p>
          </div>
        </div>
      </div>
      <div
        role="menu"
        aria-label={`Acciones de ${ficha.name}`}
        className="min-h-0 space-y-0.5 overflow-y-auto px-3 pb-2 pt-3"
        data-no-sheet-drag
      >
        <Link role="menuitem" href={`/titulos/${ficha.id}`} onClick={onClose} className={menuRowClass}>
          <MenuDisc><FichaIcon /></MenuDisc>
          <MenuRowText title="Ver ficha" />
        </Link>
        <button type="button" role="menuitem" onClick={() => onTonight(ficha)} className={menuRowClass}>
          <MenuDisc><MoonIcon size={18} /></MenuDisc>
          <MenuRowText
            title={ficha.pinned ? "Elegida para esta noche" : "Esta noche"}
            hint={ficha.pinned ? "Ya está primera en Inicio" : "Aparece primera en Inicio"}
          />
        </button>
        {ficha.rank > 1 ? (
          <button type="button" role="menuitem" onClick={() => onMoveToTop(ficha)} className={menuRowClass}>
            <MenuDisc><UpIcon /></MenuDisc>
            <MenuRowText title="Subir al principio" hint={`#${ficha.rank} → #1`} />
          </button>
        ) : null}
        <button type="button" role="menuitem" onClick={() => onNote(ficha)} className={menuRowClass}>
          <MenuDisc><PenIcon /></MenuDisc>
          <MenuRowText
            title={ficha.queueNote ? "Editar tu nota" : "Anotar por qué la quiero ver"}
            hint={ficha.queueNote ? `«${ficha.queueNote}»` : undefined}
          />
        </button>
        <button type="button" role="menuitem" aria-haspopup="dialog" onClick={() => onMove(ficha)} className={menuRowClass}>
          <MenuDisc><ListIcon /></MenuDisc>
          <MenuRowText title="Mover a una lista" />
        </button>
        <span aria-hidden="true" className="mx-3 my-1 block h-px bg-white/8" />
        <button type="button" role="menuitem" onClick={() => onNotTonight(ficha)} className={menuRowClass}>
          <MenuDisc><ClockIcon size={18} /></MenuDisc>
          <MenuRowText title="Ahora no" hint="Dos semanas fuera de Inicio; la lista la conserva" />
        </button>
        <button type="button" role="menuitem" onClick={() => onRemove(ficha)} className={menuRowClass}>
          <MenuDisc danger><TrashIcon /></MenuDisc>
          <MenuRowText title="Quitar de Quiero ver" />
        </button>
      </div>
    </div>
  );
};
