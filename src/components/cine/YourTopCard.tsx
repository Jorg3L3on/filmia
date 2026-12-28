"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { saveYearTop } from "@/app/actions/cine";
import { Button } from "@/components/Button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CineIcon } from "@/components/cine/CineUi";
import { ListItemOrderControls } from "@/components/ListItemOrderControls";
import { PosterImage } from "@/components/PosterImage";
import { CompartirTop } from "@/components/share/top/CompartirTop";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { answerOr } from "@/lib/action-answer";
import { startTopLabel, watchedOfYearCopy, YEAR_TOP_ADD_NUDGE, YEAR_TOP_MAX, yourTopLabel } from "@/lib/cine-top";
import type { UserYearTop, WatchedOfYear } from "@/lib/cine-top-store";
import { cn } from "@/lib/cn";
import type { TopParaCompartir } from "@/lib/share-top-store";
import { showToast } from "@/lib/toast";
import { toastPoster } from "@/lib/toast-alerts";
import { buttonClass, focusRing, posterFrame } from "@/lib/ui";

/** What closing the sheet would lose. */
type Draft = "clean" | "changed" | "saving";

type YourTopCardProps = {
  year: number;
  top: UserYearTop | null;
  /** The person's tops that can be shared, this one among them. */
  tops: readonly TopParaCompartir[];
  /** Movies of `year` the user saw, best-rated first: what the top can hold. */
  watched: WatchedOfYear[];
  /** A year that is over: nothing new to see in theaters, point at the IMDb top instead. */
  past?: boolean;
  /** Where the IMDb top of this year is on the page (null when it is not there yet). */
  topHref?: string | null;
  /** `row`: one line that opens the list, inside Cine's podium (FIL-100). */
  variant?: "card" | "row";
};

/** «Tu lista de {año}» next to the IMDb top: armar, or the first three and «Editar». */
export const YourTopCard = ({ year, top, tops, watched, past = false, topHref = null, variant = "card" }: YourTopCardProps) => {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const films = top?.films ?? [];
  const label = yourTopLabel(year);
  const [draft, setDraft] = useState<Draft>("clean");
  const [asking, setAsking] = useState(false);
  const dragFrom = useRef<number | null>(null);
  const close = () => {
    setAsking(false);
    setDraft("clean");
    setOpen(false);
  };
  /** Outside, Back, Escape, the handle and «Cancelar» all come here: what is not saved asks first. */
  const leave = () => {
    if (draft === "saving") {
      return;
    }
    if (draft === "changed") {
      setAsking(true);
      return;
    }
    close();
  };
  const sheet = (
    <>
      <Sheet open={open} onClose={leave} labelledBy={titleId} align="bottom" layer="top" dragDismiss={draft === "clean"} portal>
        {/* With changes the sheet stays put while it asks, so the handle only measures the pull. */}
        <div
          className="touch-none"
          onPointerDown={(event) => {
            dragFrom.current = draft === "changed" ? event.clientY : null;
            if (draft === "changed") {
              event.currentTarget.setPointerCapture(event.pointerId);
            }
          }}
          onPointerUp={(event) => {
            if (dragFrom.current != null && event.clientY - dragFrom.current > 60) {
              leave();
            }
            dragFrom.current = null;
          }}
        >
          <SheetHandle className="mt-3" />
        </div>
        {open ? (
          <YearTopBuilder
            key={top?.titleIds.join(",") ?? "new"}
            year={year}
            titleId={titleId}
            initial={top?.titleIds ?? []}
            watched={watched}
            onDraft={setDraft}
            onCancel={leave}
            onDone={close}
          />
        ) : null}
      </Sheet>
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        title="¿Salir sin guardar?"
        description={`Los cambios de tu lista de ${year} se van a perder.`}
        cancelLabel="Seguir aquí"
        confirmLabel="Descartar"
        onConfirm={close}
      />
    </>
  );

  if (variant === "row") {
    if (watched.length === 0) {
      return null;
    }
    return (
      <div className="order-last mt-2 flex w-full items-center gap-4 border-t border-white/12 pt-2.5 lg:order-first lg:mt-0 lg:w-auto lg:border-0 lg:pt-0">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className={cn("flex min-h-12 min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium lg:hidden", focusRing)}
        >
          <CineIcon name="trophy" className="size-[17px]" />
          <span className="min-w-0 flex-1">{films.length > 0 ? `Editar tu lista de ${year}` : `Tu propia lista de ${year}`}</span>
          <CineIcon name="right" className="size-[17px]" />
        </button>
        {/* Wide screens: one more glass button beside «Ver las 100». */}
        <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={cn("cine-vidrio is-chico press-scale !hidden lg:!inline-flex", focusRing)}>
          <CineIcon name="trophy" className="size-[17px]" />
          {films.length > 0 ? "Editar tu lista" : "Tu propia lista"}
        </button>
        {top && films.length > 0 ? (
          <CompartirTop tops={tops} year={year} ariaLabel={`Compartir tu lista de ${year}`} className={cn("inline-flex min-h-12 items-center text-sm font-medium text-[#c4cad1] hover:text-white", focusRing)}>
            Compartir
          </CompartirTop>
        ) : null}
        {sheet}
      </div>
    );
  }

  return (
    <div className={"vidrio-panel space-y-3.5 p-4"}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-semibold tracking-[-0.02em] text-paper">{label}</h2>
        {top && films.length > 0 ? (
          <CompartirTop tops={tops} year={year} ariaLabel={`Compartir tu lista de ${year}`} className={buttonClass({ variant: "secondary", size: "sm", className: "shrink-0" })}>
            Compartir
          </CompartirTop>
        ) : null}
      </div>

      {films.length > 0 ? (
        <ol className="space-y-2">
          {films.slice(0, 3).map((film, index) => (
            <li key={film.titleId} className="flex items-center gap-3">
              <span className="w-5 text-right font-serif text-xl font-semibold tabular-nums text-white">{index + 1}</span>
              <div className={cn(posterFrame, "w-8 shrink-0")}>
                <PosterImage name={film.name} posterPath={film.posterPath} sizes="32px" tmdbSize="w185" />
              </div>
              <span className="truncate text-sm text-paper">{film.name}</span>
            </li>
          ))}
        </ol>
      ) : watched.length === 0 ? (
        <p className="text-sm leading-5 text-[#dfe3e7]">
          Aún no has visto películas de {year}.{" "}
          {past && topHref ? (
            <a href={topHref} className={cn("font-semibold text-white underline decoration-white/40 underline-offset-4", focusRing)}>
              Mira el top de IMDb <span aria-hidden="true">↑</span>
            </a>
          ) : (
            <Link href="/cine/cartelera" className={cn("font-semibold text-white underline decoration-white/40 underline-offset-4", focusRing)}>
              Mira la cartelera <span aria-hidden="true">›</span>
            </Link>
          )}
        </p>
      ) : (
        <p className="text-sm leading-5 text-[#dfe3e7]">{watchedOfYearCopy(year, watched.length)}</p>
      )}

      {films.length > 0 && films.length < watched.length ? <p className="text-sm leading-5 text-[#dfe3e7]">{YEAR_TOP_ADD_NUDGE}</p> : null}

      {watched.length > 0 ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={buttonClass({ variant: "secondary" })}
        >
          {films.length > 0 ? "Editar" : startTopLabel(watched.length)}
        </button>
      ) : null}

      {sheet}
    </div>
  );
};

/** The sheet: your picks in order (drag, arrows or ×), then every film of that year you saw (tap adds). */
const YearTopBuilder = ({
  year,
  titleId,
  initial,
  watched,
  onDraft,
  onCancel,
  onDone,
}: {
  year: number;
  titleId: string;
  initial: string[];
  watched: WatchedOfYear[];
  onDraft: (draft: Draft) => void;
  onCancel: () => void;
  onDone: () => void;
}) => {
  const router = useRouter();
  const [arrived] = useState(() => initial.filter((id) => watched.some((film) => film.titleId === id)));
  const [picked, setPicked] = useState(arrived);
  const [error, setError] = useState<string | null>(null);
  const [pending, startSave] = useTransition();
  const draft: Draft = pending ? "saving" : picked.join() === arrived.join() ? "clean" : "changed";
  useEffect(() => onDraft(draft), [draft, onDraft]);
  const byId = new Map(watched.map((film) => [film.titleId, film]));
  const full = picked.length >= YEAR_TOP_MAX;

  const toggle = (id: string) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : current.length >= YEAR_TOP_MAX ? current : [...current, id],
    );
  const move = (index: number, direction: "up" | "down") =>
    setPicked((current) => {
      const next = [...current];
      const target = direction === "up" ? index - 1 : index + 1;
      if (target < 0 || target >= next.length) {
        return current;
      }
      [next[index], next[target]] = [next[target] as string, next[index] as string];
      return next;
    });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) {
      return;
    }
    setPicked((current) => {
      const from = current.indexOf(String(active.id));
      const to = current.indexOf(String(over.id));
      return from < 0 || to < 0 ? current : arrayMove(current, from, to);
    });
  };

  const save = () => {
    setError(null);
    startSave(async () => {
      const result = await answerOr(() => saveYearTop(year, picked), (error) => ({ ok: false as const, error }));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const lead = watched.find((film) => film.titleId === picked[0]);
      showToast({
        title: picked.length > 0 ? "Lista guardada" : "Lista borrada",
        description: yourTopLabel(year),
        poster: toastPoster(lead?.posterPath),
      });
      router.refresh();
      onDone();
    });
  };

  return (
    <div className="flex max-h-[80dvh] flex-col px-5 pb-6 pt-2" data-no-sheet-drag>
      <header className="space-y-1 pb-3">
        <h3 id={titleId} className="font-serif text-2xl font-semibold tracking-[-0.02em] text-paper">
          {yourTopLabel(year)}
        </h3>
        <p className="text-sm leading-5 text-[#dfe3e7]">
          Toca para agregar las que quieras. Solo películas estrenadas en {year} que ya viste.
        </p>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain">
        {picked.length > 0 ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={picked} strategy={verticalListSortingStrategy}>
              <ol className="space-y-1.5" aria-label="Orden de tu lista">
                {picked.map((id, index) => {
                  const film = byId.get(id);
                  return film ? (
                    <SortableTopRow
                      key={id}
                      film={film}
                      position={index + 1}
                      canMoveUp={index > 0}
                      canMoveDown={index < picked.length - 1}
                      onMove={(direction) => move(index, direction)}
                      onRemove={() => toggle(id)}
                    />
                  ) : null;
                })}
              </ol>
            </SortableContext>
          </DndContext>
        ) : null}

        <ul className="grid grid-cols-4 gap-2.5 sm:grid-cols-5">
          {watched.map((film) => {
            const position = picked.indexOf(film.titleId);
            const chosen = position >= 0;
            return (
              <li key={film.titleId}>
                <button
                  type="button"
                  onClick={() => toggle(film.titleId)}
                  disabled={!chosen && full}
                  aria-pressed={chosen}
                  aria-label={chosen ? `${film.name}, número ${position + 1}. Quitar` : `Agregar ${film.name}`}
                  className={cn("relative block w-full text-left disabled:opacity-40", focusRing)}
                >
                  <div className={cn(posterFrame, "relative", chosen && "cine-elegida")}>
                    <PosterImage name={film.name} posterPath={film.posterPath} sizes="80px" tmdbSize="w185" />
                    {chosen ? (
                      <span className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-white text-sm font-bold text-[#14181d]">
                        {position + 1}
                      </span>
                    ) : null}
                  </div>
                  <span className="mt-1 line-clamp-2 text-sm leading-[1.214] break-words hyphens-auto text-[#dfe3e7]">{film.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {error ? <p role="alert" className="vidrio-aviso mt-3">{error}</p> : null}
      <div className="flex items-center gap-2 pt-4">
        <Button variant="secondary" onClick={onCancel} disabled={pending} className="flex-1">
          Cancelar
        </Button>
        <Button onClick={save} disabled={pending} aria-busy={pending} className="flex-1">
          {pending ? "Guardando…" : "Guardar"}
        </Button>
      </div>
    </div>
  );
};

/** One place in the top: drag handle (or the arrows), number, poster, name, remove. */
const SortableTopRow = ({
  film,
  position,
  canMoveUp,
  canMoveDown,
  onMove,
  onRemove,
}: {
  film: WatchedOfYear;
  position: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: "up" | "down") => void;
  onRemove: () => void;
}) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: film.titleId,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "cine-fila flex items-center gap-2 py-1.5 pl-1 pr-1.5",
        isDragging && "z-30 shadow-panel",
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Arrastrar ${film.name}`}
        className={cn(
          "inline-flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-[#c4cad1] hover:text-paper active:cursor-grabbing",
          focusRing,
        )}
      >
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-4">
          <circle cx="9" cy="6" r="1.6" />
          <circle cx="15" cy="6" r="1.6" />
          <circle cx="9" cy="12" r="1.6" />
          <circle cx="15" cy="12" r="1.6" />
          <circle cx="9" cy="18" r="1.6" />
          <circle cx="15" cy="18" r="1.6" />
        </svg>
      </button>
      <span className="w-5 text-right font-serif text-xl font-semibold tabular-nums text-white">{position}</span>
      <div className={cn(posterFrame, "w-8 shrink-0")}>
        <PosterImage name={film.name} posterPath={film.posterPath} sizes="32px" tmdbSize="w185" />
      </div>
      <span className="line-clamp-2 min-w-0 flex-1 text-sm leading-tight break-words text-paper">{film.name}</span>
      <ListItemOrderControls canMoveUp={canMoveUp} canMoveDown={canMoveDown} onMove={onMove} />
      <button
        type="button"
        aria-label={`Quitar ${film.name}`}
        onClick={onRemove}
        className={cn("vidrio vidrio-toque flex size-8 shrink-0 items-center justify-center", focusRing)}
      >
        <span aria-hidden="true">×</span>
      </button>
    </li>
  );
};
