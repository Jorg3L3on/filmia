"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { saveYearTop } from "@/app/actions/cine";
import { PosterImage } from "@/components/PosterImage";
import { ABRIR_AGREGAR } from "@/components/lists/YearTopAgregarFila";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { YEAR_TOP_ADD_NUDGE, YEAR_TOP_SIZE } from "@/lib/cine-top";
import { cn } from "@/lib/cn";
import { mejorTitle } from "@/lib/inicio/mejor";
import { agregarPie, avisoDeLugar, candidatasDe, lugaresLibres, moverALugar, moverLugar, sameOrder, type EditarParam } from "@/lib/inicio/mejor-editar";
import { focusRing } from "@/lib/ui";

/** A film as the two sheets need it: what is in the top, and what the person saw that year. */
export type EditarFilm = { titleId: string; name: string; posterPath: string | null; rating: number | null; meta: string };

const Icon = ({ d, className, width = 2.2 }: { d: string; className?: string; width?: number }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d={d} />
  </svg>
);
const MAS = "M12 5v14M5 12h14";
const ORDENAR = "M8 5v14M5 8l3-3 3 3M16 19V5M13 16l3 3 3-3";

const openButton = "press-scale inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-[18px] text-[0.9375rem] font-semibold text-paper";
const eyebrow = "text-[11px] font-semibold uppercase leading-4 tracking-[0.16em] text-cine";

/**
 * «Agregar película» and «Ordenar» on the open top of the year (FIL-I85-5). Adding saves at once
 * (the place fills, «Es tu número N»); ordering is a draft that «Listo» saves and «Cancelar»
 * drops. Both go through `saveYearTop`, so the order is the one Cine shows.
 */
export const YearTopEditar = ({ year, top, watched, initial = null }: { year: number; top: EditarFilm[]; watched: EditarFilm[]; initial?: EditarParam | null }) => {
  const router = useRouter();
  const [panel, setPanel] = useState<EditarParam | null>(initial);
  const [order, setOrder] = useState(() => top.map((film) => film.titleId));
  const [seen, setSeen] = useState(top);
  // The page sent a new top (a refresh after saving): follow it.
  if (seen !== top) {
    setSeen(top);
    setOrder(top.map((film) => film.titleId));
  }
  const byId = new Map([...watched, ...top].map((film) => [film.titleId, film]));
  const close = (changed: boolean) => {
    setPanel(null);
    if (changed) router.refresh();
  };
  // The list's last row, «Agrega tu número N», opens the same sheet.
  useEffect(() => {
    const open = () => setPanel("agregar");
    window.addEventListener(ABRIR_AGREGAR, open);
    return () => window.removeEventListener(ABRIR_AGREGAR, open);
  }, []);
  const addId = useId();
  const orderId = useId();
  return (
    <>
      <div className="inicio-enter relative mt-[18px] flex gap-2.5" data-lista="editar">
        <button type="button" onClick={() => setPanel("agregar")} className={cn(openButton, "btn-cristal flex-1", focusRing)}>
          <Icon d={MAS} className="size-[18px]" />
          Agregar película
        </button>
        <button type="button" onClick={() => setPanel("ordenar")} disabled={order.length < 2} className={cn(openButton, "btn-vidrio disabled:opacity-50", focusRing)}>
          <Icon d={ORDENAR} className="size-[18px]" />
          Ordenar
        </button>
      </div>
      <Sheet open={panel === "agregar"} onClose={() => close(true)} labelledBy={addId} align="bottom" layer="top" portal>
        <SheetHandle />
        {panel === "agregar" ? <Agregar year={year} titleId={addId} order={order} onOrder={setOrder} watched={watched} byId={byId} onDone={() => close(true)} /> : null}
      </Sheet>
      <Sheet open={panel === "ordenar"} onClose={() => close(false)} labelledBy={orderId} align="bottom" layer="top" portal>
        <SheetHandle />
        {panel === "ordenar" ? <Ordenar year={year} titleId={orderId} order={order} byId={byId} onSaved={(next) => { setOrder(next); close(true); }} onCancel={() => close(false)} /> : null}
      </Sheet>
    </>
  );
};

const Poster = ({ film, className }: { film: EditarFilm; className: string }) => (
  <span className={cn("block shrink-0 overflow-hidden", className)}>
    <PosterImage name="" posterPath={film.posterPath} sizes="46px" tmdbSize="w185" ratio="fill" />
  </span>
);

/** The sheet that adds: free places on top, a search, and what the person saw that year and has not placed. */
const Agregar = ({ year, titleId, order, onOrder, watched, byId, onDone }: { year: number; titleId: string; order: string[]; onOrder: (next: string[]) => void; watched: EditarFilm[]; byId: Map<string, EditarFilm>; onDone: () => void }) => {
  const [query, setQuery] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startSave] = useTransition();
  const [saving, setSaving] = useState<string | null>(null);
  const libres = lugaresLibres(order.length);
  // What was just added stays in the list, as «Es tu número N».
  const rows = [...watched.filter((film) => added.includes(film.titleId)), ...candidatasDe(watched, order, query)];
  const add = (film: EditarFilm) => {
    if (pending) return;
    setError(null);
    setSaving(film.titleId);
    startSave(async () => {
      const next = [...order, film.titleId];
      const result = await saveYearTop(year, next);
      setSaving(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onOrder(next);
      setAdded((current) => [...current, film.titleId]);
    });
  };
  return (
    <div className="flex max-h-[86dvh] w-full flex-col px-4 pb-5 pt-1" data-no-sheet-drag data-lista="agregar">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={eyebrow}>{mejorTitle(year)}</p>
          <h2 id={titleId} className="font-serif text-[1.5625rem] font-semibold leading-tight text-paper">
            Agregar película
          </h2>
        </div>
        <button type="button" onClick={onDone} aria-label="Cerrar" className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-white/[0.07] text-paper", focusRing)}>
          <Icon d="M6 6l12 12M18 6L6 18" className="size-[18px]" />
        </button>
      </header>

      <div className="mt-3.5 flex flex-col gap-2">
        <p className="text-[0.78rem] text-fog">{order.length >= YEAR_TOP_SIZE && libres.length === 0 && added.length === 0 ? `Tu siguiente lugar es el ${order.length + 1}` : libres.length === 1 || added.length + libres.length === 1 ? "Tu lugar libre" : "Tus lugares libres"}</p>
        <div className="flex gap-2" aria-hidden="true">
          {added.slice(-3).map((id) => {
            const film = byId.get(id);
            return film ? (
              <span key={id} className="flex h-[60px] min-w-0 flex-1 items-center gap-2 rounded-[14px] border border-success/40 bg-success/10 px-2 py-1.5">
                <Poster film={film} className="h-[45px] w-[30px] rounded-[5px]" />
                <span className="flex min-w-0 flex-col">
                  <span className="font-serif text-[1.0625rem] font-bold leading-none text-success tabular-nums">{order.indexOf(id) + 1}</span>
                  <span className="truncate text-[0.72rem] font-semibold text-paper">{film.name.split(":")[0]}</span>
                </span>
              </span>
            ) : null;
          })}
          {libres.slice(0, Math.max(0, 3 - Math.min(3, added.length))).map((rank) => (
            <span key={rank} className="mejor-hueco flex h-[60px] min-w-0 flex-1 items-center gap-2 rounded-[14px] px-2 py-1.5">
              <span className="block h-[45px] w-[30px] shrink-0 rounded-[5px] bg-cine/[0.12]" />
              <span className="flex flex-col">
                <span className="font-serif text-[1.0625rem] font-bold leading-none text-cine tabular-nums">{rank}</span>
                <span className="text-[0.72rem] font-semibold text-fog">Libre</span>
              </span>
            </span>
          ))}
        </div>
      </div>

      <label className="mt-4 flex h-12 shrink-0 items-center gap-2.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-4 focus-within:border-accent/60">
        <Icon d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5" className="size-[18px] shrink-0 text-fog" width={2} />
        <span className="sr-only">Busca una película de {year}</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Busca una película de ${year}`} className="min-w-0 flex-1 bg-transparent text-base text-paper outline-none placeholder:text-fog" />
      </label>
      <p className="mt-2 text-[0.78rem] text-fog">Solo entran películas de {year} que ya viste.</p>

      <ul className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-label={`Vistas en ${year}`}>
        {rows.map((film) => {
          const rank = order.indexOf(film.titleId) + 1;
          return (
            <li key={film.titleId} className="flex min-h-[84px] items-center gap-3 border-t border-white/[0.07] py-2">
              <Poster film={film} className="h-[69px] w-[46px] rounded-md" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 font-serif text-[1.0625rem] font-semibold leading-[1.15] text-paper [overflow-wrap:anywhere]">{film.name}</span>
                <span className="mt-0.5 truncate text-[0.78rem] text-fog tabular-nums">{film.meta}</span>
              </span>
              {rank > 0 ? (
                <span className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-success/[0.14] px-3 text-xs font-semibold text-success" role="status">
                  <Icon d="M5 12.5l4.5 4.5L19 7.5" className="size-[15px]" />
                  Es tu número {rank}
                </span>
              ) : (
                <button type="button" onClick={() => add(film)} disabled={pending} aria-label={`Agregar ${film.name}`} className={cn("btn-marfil press-scale gap-1.5 disabled:opacity-40", focusRing)}>
                  <Icon d={MAS} className="size-4" />
                  {saving === film.titleId ? "Agregando…" : "Agregar"}
                </button>
              )}
            </li>
          );
        })}
        {rows.length === 0 ? (
          <li className="border-t border-white/[0.07] py-4 text-sm text-fog text-pretty">
            {query.trim() ? `No hay películas de ${year} que hayas visto con ese nombre.` : `Ya colocaste todas las películas de ${year} que has visto. Marca otra como vista y aparecerá aquí.`}
          </li>
        ) : null}
      </ul>

      <p className="pt-3 text-sm text-fog">{YEAR_TOP_ADD_NUDGE}</p>
      {error ? <p className="pt-3 text-sm text-danger" role="alert">{error}</p> : null}
      <div className="flex shrink-0 items-center gap-3 pt-3">
        <p className="min-w-0 flex-1 text-[0.8125rem] text-[#c9ced4] tabular-nums" aria-live="polite">{agregarPie(order.length)}</p>
        <button type="button" onClick={onDone} className={cn(openButton, "btn-cristal min-w-[120px]", focusRing)}>
          Listo
        </button>
      </div>
    </div>
  );
};

/** The sheet that orders: drag by the handle or use the arrows; nothing is saved until «Listo». */
const Ordenar = ({ year, titleId, order, byId, onSaved, onCancel }: { year: number; titleId: string; order: string[]; byId: Map<string, EditarFilm>; onSaved: (next: string[]) => void; onCancel: () => void }) => {
  const [draft, setDraft] = useState(order);
  const [moved, setMoved] = useState<string | null>(null);
  // The film whose number was tapped: the next number tapped is the place it goes to.
  const [picked, setPicked] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startSave] = useTransition();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const apply = (next: string[], id: string) => {
    if (next === draft) return;
    setDraft(next);
    setMoved(id);
    setAviso(avisoDeLugar(byId.get(id)?.name ?? "La película", next.indexOf(id) + 1));
  };
  const onNumber = (id: string, rank: number) => {
    if (!picked) {
      setPicked(id);
      return;
    }
    const from = draft.indexOf(picked);
    setPicked(null);
    if (picked !== id) apply(moverALugar(draft, from, rank), picked);
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = draft.indexOf(String(active.id));
    const to = draft.indexOf(String(over.id));
    if (from >= 0 && to >= 0) apply(arrayMove(draft, from, to), String(active.id));
  };
  const save = () => {
    if (sameOrder(draft, order)) {
      onCancel();
      return;
    }
    setError(null);
    startSave(async () => {
      const result = await saveYearTop(year, draft);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved(draft);
    });
  };
  return (
    <div className="flex max-h-[86dvh] w-full flex-col px-4 pb-5 pt-1" data-no-sheet-drag data-lista="ordenar">
      <header>
        <p className={eyebrow}>{mejorTitle(year)}</p>
        <h2 id={titleId} className="font-serif text-[1.5625rem] font-semibold leading-tight text-paper">
          Ordenar
        </h2>
        <p className="mt-1 text-[0.8125rem] text-fog">Arrastra, usa las flechas o toca un número y luego el lugar al que va. Los tres primeros son tu podio.</p>
      </header>
      <p className="mt-2 min-h-5 text-[0.8125rem] font-semibold text-[var(--accent-tint)]" aria-live="polite" data-lista="aviso">
        {aviso}
      </p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={draft} strategy={verticalListSortingStrategy}>
          <ol className="mt-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain" aria-label="Orden de tu top">
            {draft.map((id, index) => {
              const film = byId.get(id);
              return film ? (
                <Fila
                  key={id}
                  film={film}
                  rank={index + 1}
                  lifted={moved === id}
                  picked={picked === id}
                  waiting={picked != null}
                  onNumber={() => onNumber(id, index + 1)}
                  podiumEnd={index === 2 && draft.length > 3}
                  canUp={index > 0}
                  canDown={index < draft.length - 1}
                  onMove={(direction) => apply(moverLugar(draft, index, direction), id)}
                />
              ) : null;
            })}
          </ol>
        </SortableContext>
      </DndContext>
      {error ? <p className="pt-3 text-sm text-danger" role="alert">{error}</p> : null}
      <div className="flex shrink-0 gap-2.5 pt-3">
        <button type="button" onClick={onCancel} className={cn(openButton, "btn-vidrio flex-1", focusRing)}>
          Cancelar
        </button>
        <button type="button" onClick={save} disabled={pending} className={cn(openButton, "btn-cristal flex-1 disabled:opacity-60", focusRing)}>
          {pending ? "Guardando…" : "Listo"}
        </button>
      </div>
    </div>
  );
};

const arrow = "grid size-11 place-items-center text-paper disabled:text-white/25";

const Fila = ({ film, rank, lifted, picked, waiting, onNumber, podiumEnd, canUp, canDown, onMove }: { film: EditarFilm; rank: number; lifted: boolean; picked: boolean; waiting: boolean; onNumber: () => void; podiumEnd: boolean; canUp: boolean; canDown: boolean; onMove: (direction: "up" | "down") => void }) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: film.titleId });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-fila={rank}
      className={cn(
        "relative flex min-h-[76px] items-center gap-2.5 rounded-2xl border border-transparent py-1.5 pl-0.5 pr-1.5",
        podiumEnd && "mb-3",
        (lifted || isDragging || picked) && "border-accent/60 bg-[#232a32]",
        isDragging && "z-30 shadow-[0_22px_40px_-14px_#000]",
      )}
    >
      <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Arrastrar ${film.name}`} className={cn("grid h-11 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-faint active:cursor-grabbing", focusRing)}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-5">
          <circle cx="9" cy="6" r="1.6" />
          <circle cx="15" cy="6" r="1.6" />
          <circle cx="9" cy="12" r="1.6" />
          <circle cx="15" cy="12" r="1.6" />
          <circle cx="9" cy="18" r="1.6" />
          <circle cx="15" cy="18" r="1.6" />
        </svg>
      </button>
      <button
        type="button"
        onClick={onNumber}
        aria-pressed={picked}
        aria-label={picked ? `Número ${rank}: elige el lugar al que va ${film.name}` : waiting ? `Llevar aquí, al lugar ${rank}` : `Número ${rank}: toca para mover ${film.name}`}
        className={cn("grid h-11 min-w-[38px] shrink-0 place-items-center rounded-lg text-center font-serif text-[1.75rem] font-semibold leading-none tabular-nums", rank === 1 ? "text-cine" : rank <= 3 ? "text-paper" : "text-[#aab1b9]", picked && "bg-accent/20 text-paper", waiting && !picked && "ring-1 ring-accent/40", focusRing)}
      >
        {rank}
      </button>
      <Poster film={film} className="h-[63px] w-[42px] rounded-md" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 font-serif text-base font-semibold leading-[1.18] text-paper [overflow-wrap:anywhere]">{film.name}</span>
        <span className="truncate text-xs text-fog tabular-nums">{film.meta}</span>
      </span>
      <span className="flex h-11 shrink-0 items-center rounded-full border border-white/10 bg-white/[0.07]" role="group" aria-label={`Mover ${film.name}`}>
        <button type="button" onClick={() => onMove("up")} disabled={!canUp} aria-label="Subir un lugar" className={cn(arrow, "rounded-l-full", focusRing)}>
          <Icon d="M6 14l6-6 6 6" className="size-[19px]" />
        </button>
        <span className="h-[18px] w-px bg-white/[0.16]" aria-hidden="true" />
        <button type="button" onClick={() => onMove("down")} disabled={!canDown} aria-label="Bajar un lugar" className={cn(arrow, "rounded-r-full", focusRing)}>
          <Icon d="M6 10l6 6 6-6" className="size-[19px]" />
        </button>
      </span>
    </li>
  );
};
