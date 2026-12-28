"use client";

import { MarkWatchedSheet } from "@/components/MarkWatchedSheet";
import { WatchlistFichaMenu } from "@/components/watchlist/WatchlistFichaMenu";
import { MoveToListSheet } from "@/components/lists/MoveToListSheet";
import { WatchlistNoteSheet } from "@/components/watchlist/WatchlistNoteSheet";
import type { FichaView, MoveList } from "@/components/watchlist/types";
import type { QueuePlace } from "@/lib/queue-place";

type WatchlistSheetsProps = {
  markTarget: FichaView | null;
  menuTarget: FichaView | null;
  noteTarget: FichaView | null;
  moveTarget: FichaView | null;
  /** Where «Mover a una lista» can take a title. */
  moveLists: readonly MoveList[];
  onCloseMark: () => void;
  onWatchedSaved: (ficha: FichaView, rating: number | null, place: QueuePlace | null) => void;
  onWatchedError: (ficha: FichaView) => void;
  onCloseMenu: () => void;
  onTonight: (ficha: FichaView) => void;
  onMoveToTop: (ficha: FichaView) => void;
  onNote: (ficha: FichaView) => void;
  onNotTonight: (ficha: FichaView) => void;
  onRemove: (ficha: FichaView) => void;
  onCloseNote: () => void;
  onSaveNote: (ficha: FichaView, note: string) => Promise<string | null>;
  onMove: (ficha: FichaView) => void;
  onCloseMove: () => void;
  onMoveTo: (ficha: FichaView, list: MoveList) => void;
};

/** The sheets of the cartelera (one instance each): Vi esto · menú · nota · mover. */
export const WatchlistSheets = ({
  markTarget,
  menuTarget,
  noteTarget,
  moveTarget,
  moveLists,
  onCloseMark,
  onWatchedSaved,
  onWatchedError,
  onCloseMenu,
  onTonight,
  onMoveToTop,
  onNote,
  onNotTonight,
  onRemove,
  onCloseNote,
  onSaveNote,
  onMove,
  onCloseMove,
  onMoveTo,
}: WatchlistSheetsProps) => (
  <>
    <MarkWatchedSheet
      open={Boolean(markTarget)}
      titleId={markTarget?.id ?? ""}
      titleName={markTarget?.name ?? ""}
      rating={markTarget?.rating ?? null}
      review={markTarget?.review ?? null}
      // The row's platform preselects «Dónde la vi» (FIL-I24-4, like Hoy since FIL-I21-1);
      // undefined when it has none, so the sheet starts on «Ninguna» and sends nothing.
      platform={markTarget?.platform?.platform ?? undefined}
      silent
      onClose={onCloseMark}
      onSaved={(_watchedAt, rating, { place }) => {
        if (markTarget) onWatchedSaved(markTarget, rating, place);
      }}
      onError={() => {
        if (markTarget) onWatchedError(markTarget);
      }}
    />
    <WatchlistFichaMenu
      ficha={menuTarget}
      onClose={onCloseMenu}
      onTonight={(ficha) => {
        onCloseMenu();
        onTonight(ficha);
      }}
      onMoveToTop={(ficha) => {
        onCloseMenu();
        onMoveToTop(ficha);
      }}
      onNote={(ficha) => {
        onCloseMenu();
        onNote(ficha);
      }}
      onMove={(ficha) => {
        onCloseMenu();
        onMove(ficha);
      }}
      onNotTonight={(ficha) => {
        onCloseMenu();
        onNotTonight(ficha);
      }}
      onRemove={(ficha) => {
        onCloseMenu();
        onRemove(ficha);
      }}
    />
    <WatchlistNoteSheet ficha={noteTarget} onClose={onCloseNote} onSave={onSaveNote} />
    <MoveToListSheet
      title={moveTarget}
      from="Quiero ver"
      lists={moveLists}
      onClose={onCloseMove}
      onPick={(ficha, list) => {
        onCloseMove();
        onMoveTo(ficha, list);
      }}
    />
  </>
);
