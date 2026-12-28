"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ListItemOrderControls } from "@/components/ListItemOrderControls";
import { PosterImage } from "@/components/PosterImage";
import type { FichaView } from "@/components/watchlist/types";
import { cn } from "@/lib/cn";
import { focusRing, glassRowClass } from "@/lib/ui";

type WatchlistReorderRowProps = {
  ficha: FichaView;
  position: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  pendingOrder?: boolean;
  onMove: (direction: "up" | "down") => void;
};

/** Edit-mode row: drag handle + arrows; the whole queue reorders in place. */
export const WatchlistReorderRow = ({
  ficha,
  position,
  canMoveUp,
  canMoveDown,
  pendingOrder = false,
  onMove,
}: WatchlistReorderRowProps) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: ficha.id });

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        glassRowClass,
        "flex items-center gap-2 py-2.5 pr-2 max-[359px]:gap-1.5",
        isDragging && "z-30 border-white/70 bg-[#2b323a] shadow-panel",
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Arrastrar ${ficha.name}`}
        className={cn(
          "-mr-2.5 inline-flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-fog hover:text-paper active:cursor-grabbing",
          focusRing,
        )}
      >
        <DragHandleIcon />
      </button>
      <div className="relative w-12 shrink-0 max-[359px]:w-10">
        <PosterImage name={ficha.name} posterPath={ficha.posterPath} sizes="48px" tmdbSize="w185" className="rounded-md" />
        <span className="ficha-rank" aria-hidden="true">
          {position}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 break-words text-[0.9375rem] max-[359px]:line-clamp-3 font-medium leading-tight text-paper">
          <span className="sr-only">{position}. </span>
          {ficha.name}
        </p>
        <p className="mt-0.5 truncate text-sm text-fog">{ficha.meta.split(" · ").slice(0, 2).join(" · ")}</p>
      </div>
      <ListItemOrderControls
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        pending={pendingOrder}
        size="lg"
        onMove={onMove}
      />
    </li>
  );
};

const DragHandleIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-5">
    <circle cx="9" cy="6" r="1.6" />
    <circle cx="15" cy="6" r="1.6" />
    <circle cx="9" cy="12" r="1.6" />
    <circle cx="15" cy="12" r="1.6" />
    <circle cx="9" cy="18" r="1.6" />
    <circle cx="15" cy="18" r="1.6" />
  </svg>
);
