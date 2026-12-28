"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { buscarDelAno, deshacerLaVi, laViEnTop, masDelAno, saveYearTop, type MasDelAnoFilm } from "@/app/actions/cine";
import { toggleSigueWatchlist } from "@/app/actions/ficha-sigue";
import { PosterImage } from "@/components/PosterImage";
import { ABRIR_AGREGAR } from "@/components/lists/YearTopAbrirAgregar";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { answerOr } from "@/lib/action-answer";
import { yearTopCountLabel } from "@/lib/cine-top";
import { cn } from "@/lib/cn";
import { mejorTitle } from "@/lib/inicio/mejor";
import { avisoDeLugar, avisoQuieroVer, coincide, esTuNumero, etiquetaCelda, masDelAnoTitulo, metaCelda, moverALugar, moverLugar, sameOrder, sigueEl, sinPelicula, sumarPagina, topSigue, type EditarParam } from "@/lib/inicio/mejor-editar";
import { focusRing } from "@/lib/ui";

/** A film as the two sheets need it: what is in the top, and what the person saw that year. */
export type EditarFilm = { titleId: string; name: string; posterPath: string | null; rating: number | null; meta: string };

const Icon = ({ d, className, width = 2.2 }: { d: string; className?: string; width?: number }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" className={cn("shrink-0", className)} aria-hidden="true">
    <path d={d} />
  </svg>
);
const MAS = "M12 5v14M5 12h14";
const ORDENAR = "M8 5v14M5 8l3-3 3 3M16 19V5M13 16l3 3 3-3";
const CERRAR = "M6 6l12 12M18 6L6 18";
const GUARDAR = "M7 4.5h10a1 1 0 0 1 1 1V20l-6-4-6 4V5.5a1 1 0 0 1 1-1Z";
const ARRIBA = "M6 14l6-6 6 6";
const ABAJO = "M6 10l6 6 6-6";

const eyebrow = "text-sm font-semibold uppercase leading-[1.286] tracking-[0.12em] text-[#c4cad1]";
const subtitulo = "font-serif text-xl font-semibold leading-[1.15] tracking-[-0.022em] text-paper";
const rejilla = "grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 md:grid-cols-5 lg:gap-x-3.5 lg:gap-y-[18px]";
const NO_GUARDO = "No pudimos guardar. Intenta de nuevo.";

type Tarea = () => Promise<void>;

/**
 * «Agregar películas» and «Ordenar» on the open top of the year (FIL-I85-5, redrawn in FIL-105).
 * Adding saves at each tap; ordering is a draft that «Listo» saves and «Cancelar» drops. Both go
 * through `saveYearTop`, so the order is the one Cine shows.
 */
export const YearTopEditar = ({ year, top, watched, initial = null }: { year: number; top: EditarFilm[]; watched: EditarFilm[]; initial?: EditarParam | null }) => {
  const router = useRouter();
  const [panel, setPanel] = useState<EditarParam | null>(initial);
  const [order, setOrder] = useState(() => top.map((film) => film.titleId));
  const [seen, setSeen] = useState(top);
  // The page sent a new top (a refresh after saving): follow it. Not while the add sheet is open:
  // there the taps run ahead of the server, and the sheet's own order is the one to show.
  if (seen !== top && panel !== "agregar") {
    setSeen(top);
    setOrder(top.map((film) => film.titleId));
  }
  const byId = new Map([...watched, ...top].map((film) => [film.titleId, film]));
  // The add sheet's saves, one after another in the order of the taps; closing waits for the last.
  const cola = useRef<Promise<void>>(Promise.resolve());
  const encolar = useCallback((tarea: Tarea) => {
    cola.current = cola.current.then(tarea).catch(() => undefined);
  }, []);
  // «Listo» waits for the last save: meanwhile it says so, or the tap looks lost on a slow network.
  const [cerrando, setCerrando] = useState(false);
  const close = (changed: boolean) => {
    setCerrando(true);
    void cola.current.then(() => {
      setCerrando(false);
      setPanel(null);
      if (changed) router.refresh();
    });
  };
  // The page's free places («Agrega tu número N») open the same sheet.
  useEffect(() => {
    const open = () => setPanel("agregar");
    window.addEventListener(ABRIR_AGREGAR, open);
    return () => window.removeEventListener(ABRIR_AGREGAR, open);
  }, []);
  const addId = useId();
  const orderId = useId();
  return (
    <>
      <div className="lm-acciones inicio-enter" data-lista="editar">
        <button type="button" onClick={() => setPanel("agregar")} className={cn("cine-cristal press-scale min-w-0 flex-1 lg:flex-none", focusRing)}>
          <Icon d={MAS} className="size-[19px]" />
          Agregar películas
        </button>
        <button type="button" onClick={() => setPanel("ordenar")} disabled={order.length < 2} className={cn("cine-vidrio press-scale shrink-0 disabled:opacity-50", focusRing)}>
          <Icon d={ORDENAR} className="size-[19px]" width={1.9} />
          Ordenar
        </button>
      </div>
      <Sheet open={panel === "agregar"} onClose={() => close(true)} labelledBy={addId} align="center" layer="top" portal panelClassName="lm-hoja">
        <SheetHandle className="mt-3 lg:hidden" />
        {panel === "agregar" ? <Agregar year={year} titleId={addId} order={order} onOrder={setOrder} watched={watched} byId={byId} encolar={encolar} cerrando={cerrando} onDone={() => close(true)} /> : null}
      </Sheet>
      <Sheet open={panel === "ordenar"} onClose={() => close(false)} labelledBy={orderId} align="bottom" layer="top" portal>
        <SheetHandle className="mt-3" />
        {panel === "ordenar" ? <Ordenar year={year} titleId={orderId} order={order} byId={byId} onSaved={(next) => { setOrder(next); close(true); }} onCancel={() => close(false)} /> : null}
      </Sheet>
    </>
  );
};

const Poster = ({ film, className, sizes = "46px" }: { film: { posterPath: string | null }; className?: string; sizes?: string }) => (
  <span className={cn("block shrink-0 overflow-hidden", className)}>
    <PosterImage name="" posterPath={film.posterPath} sizes={sizes} tmdbSize="w185" ratio="fill" />
  </span>
);

/**
 * One poster of the grid. A tap puts the film in the next place; a tap on one that went in on this
 * visit takes it out. A film that already had its place is shown dimmed with its number, and a tap
 * does nothing: moving or removing those is «Ordenar»'s. `quiero` draws the bookmark on the other
 * corner (FIL-158): for a film not seen yet, it goes in or out of Quiero ver and nothing else happens.
 */
const Celda = ({ name, posterPath, rank, nueva, vista, ocupada = false, meta, quiero, onTap }: { name: string; posterPath: string | null; rank: number; nueva: boolean; vista: boolean; ocupada?: boolean; meta: string; quiero?: { on: boolean; onTap: () => void }; onTap: () => void }) => {
  const fija = rank > 0 && !nueva;
  return (
    <li className="relative">
      <button
        type="button"
        onClick={fija || ocupada ? undefined : onTap}
        aria-pressed={rank > 0}
        aria-disabled={fija || ocupada || undefined}
        aria-label={etiquetaCelda({ name, rank, nueva, vista })}
        data-celda={nueva ? "nueva" : fija ? "fija" : "libre"}
        className={cn("block w-full rounded-[10px] text-left", !fija && "press-scale", focusRing)}
      >
        <span className={cn("lm-pt", nueva && "is-nueva", fija && "is-fija")}>
          <PosterImage name="" posterPath={posterPath} sizes="(min-width: 64rem) 130px, (min-width: 40rem) 128px, 33vw" tmdbSize="w342" ratio="fill" />
          {rank > 0 ? (
            <span className="lm-disco is-numero">{rank}</span>
          ) : (
            <span className="lm-disco cine-disco is-sobre-poster">{ocupada ? <span className="text-lg leading-none motion-safe:animate-pulse">…</span> : <Icon d={MAS} className="size-[18px]" width={2.4} />}</span>
          )}
        </span>
        <span className="mt-[7px] line-clamp-2 min-h-[34px] text-sm font-semibold leading-[1.214] text-paper [overflow-wrap:anywhere]">{name}</span>
        <span className={cn("block truncate text-sm leading-[1.286] tabular-nums", nueva ? "text-paper" : "text-[#b4bbc3]")}>{meta}</span>
      </button>
      {quiero ? (
        <button type="button" onClick={quiero.onTap} aria-pressed={quiero.on} aria-label={`Quiero ver ${name}`} title={quiero.on ? "En tu Quiero ver" : "Guardar en Quiero ver"} data-celda-quiero className={cn("lm-guardar cine-disco is-sobre-poster press-scale", focusRing)}>
          <svg viewBox="0 0 24 24" fill={quiero.on ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-[17px]" aria-hidden="true">
            <path d={GUARDAR} />
          </svg>
        </button>
      ) : null}
    </li>
  );
};

/**
 * The sheet that adds (FIL-105): the top as it stands on top (a strip on a phone, a column on a wide
 * screen), and under it the posters of what the person saw that year and has not placed, then
 * «Más de {año}». Every tap shows at once and is saved behind it, in order (`encolar`); a save the
 * server refuses puts the sheet back where the server is and says why.
 */
const Agregar = ({ year, titleId, order, onOrder, watched, byId, encolar, cerrando, onDone }: { year: number; titleId: string; order: string[]; onOrder: (next: string[]) => void; watched: EditarFilm[]; byId: Map<string, EditarFilm>; encolar: (tarea: Tarea) => void; cerrando: boolean; onDone: () => void }) => {
  // What the sheet opened on: the grid does not reshuffle under the finger when the page refreshes behind it.
  const [inicial] = useState(order);
  const [alAbrir] = useState(watched);
  const [query, setQuery] = useState("");
  // Films that went in on this visit: the ones a second tap takes out.
  const [nuevas, setNuevas] = useState<string[]>([]);
  // Of those, the ones «Más de {año}» marked as seen, to undo that mark too.
  const [creadas, setCreadas] = useState<Record<string, { tmdbId: number; created: boolean; cola: string | null }>>({});
  // Quiero ver as the taps left it, over what the server said when each film was loaded.
  const [quiero, setQuiero] = useState<Record<number, boolean>>({});
  // Films that came from «Más de {año}»: not in the page's lists, so the sheet keeps them itself.
  const [extras, setExtras] = useState<Map<string, EditarFilm>>(new Map());
  const [enCurso, setEnCurso] = useState<number[]>([]);
  const [ultima, setUltima] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState<string | null>(null);
  // `actual` is what the screen shows, read by the handlers; `guardado` is what the server last took.
  const actual = useRef(order);
  const guardado = useRef(order);
  const known = new Map([...byId, ...extras]);
  const vistas: Record<number, string> = Object.fromEntries(Object.entries(creadas).map(([id, vista]) => [vista.tmdbId, id]));
  const topId = useId();

  const poner = (next: string[]) => {
    actual.current = next;
    onOrder(next);
  };
  const volver = () => {
    const base = guardado.current;
    poner(base);
    setNuevas((ids) => ids.filter((id) => base.includes(id)));
    setUltima(null);
  };
  // Sends the order on screen, if the server does not have it yet: several taps in a row cost one save each at most.
  const guardar = async () => {
    const meta = actual.current;
    if (sameOrder(meta, guardado.current)) return;
    const result = await saveYearTop(year, meta).catch(() => null);
    if (result?.ok) {
      guardado.current = meta;
      return;
    }
    setError(result?.error ?? NO_GUARDO);
    volver();
  };
  const agregar = (film: EditarFilm) => {
    setError(null);
    const next = [...actual.current, film.titleId];
    poner(next);
    setExtras((current) => new Map(current).set(film.titleId, film));
    setNuevas((ids) => [...ids, film.titleId]);
    setUltima(film.titleId);
    setAviso(avisoDeLugar(film.name, next.length));
    encolar(guardar);
  };
  // A film of «Más de {año}» the person had not marked: seen, and into the next place. It has no
  // Title until the server answers, so its poster waits with a spinner instead of a number.
  const laVi = (film: MasDelAnoFilm) => {
    if (enCurso.includes(film.tmdbId)) return;
    setError(null);
    setEnCurso((ids) => [...ids, film.tmdbId]);
    encolar(async () => {
      const base = actual.current;
      const result = await laViEnTop(year, { tmdbId: film.tmdbId, name: film.name, originalName: film.originalName, year: film.year, posterPath: film.posterPath }, base).catch(() => null);
      setEnCurso((ids) => ids.filter((id) => id !== film.tmdbId));
      if (!result?.ok) {
        setError(result?.error ?? NO_GUARDO);
        return;
      }
      const id = result.titleId;
      guardado.current = [...base, id];
      // Whatever moved while the server answered stays; the saves queued behind this one send it.
      const next = [...actual.current, id];
      poner(next);
      setExtras((current) => new Map(current).set(id, { titleId: id, name: film.name, posterPath: film.posterPath, rating: null, meta: "Vista" }));
      setCreadas((current) => ({ ...current, [id]: { tmdbId: film.tmdbId, created: result.created, cola: result.cola } }));
      // Seen now: it left Quiero ver.
      setQuiero((current) => ({ ...current, [film.tmdbId]: false }));
      setNuevas((ids) => [...ids, id]);
      setUltima(id);
      setAviso(avisoDeLugar(film.name, next.length));
    });
  };
  const quitar = (id: string) => {
    setError(null);
    const vista = creadas[id];
    poner(sinPelicula(actual.current, id));
    setNuevas((ids) => ids.filter((other) => other !== id));
    setUltima((current) => (current === id ? null : current));
    if (!vista) {
      encolar(guardar);
      return;
    }
    // It came in with «La vi»: out of the top, and not seen again, as it was.
    setCreadas((current) => Object.fromEntries(Object.entries(current).filter(([other]) => other !== id)));
    encolar(async () => {
      const meta = sinPelicula(actual.current, id);
      const result = await deshacerLaVi(year, id, vista.created, meta, vista.cola).catch(() => null);
      guardado.current = meta;
      if (result?.ok) {
        if (vista.cola) setQuiero((current) => ({ ...current, [vista.tmdbId]: true }));
        return;
      }
      // It could not be undone: the film is still seen, so it goes back to its place and is saved there.
      setError(result?.error ?? NO_GUARDO);
      setCreadas((current) => ({ ...current, [id]: vista }));
      setNuevas((ids) => [...ids.filter((other) => other !== id), id]);
      poner([...actual.current.filter((other) => other !== id), id]);
      await guardar();
    });
  };
  // The bookmark: in or out of Quiero ver, shown at once and saved in the same queue as the rest,
  // so a film saved and then added to the top is written in that order.
  const guardarEnQuieroVer = (film: MasDelAnoFilm, on: boolean) => {
    setError(null);
    setQuiero((current) => ({ ...current, [film.tmdbId]: on }));
    setAviso(avisoQuieroVer(film.name, on));
    encolar(async () => {
      const result = await toggleSigueWatchlist({ tmdbId: film.tmdbId, name: film.name, originalName: film.originalName, year: film.year, posterPath: film.posterPath }, on).catch(() => null);
      if (result?.ok) return;
      setError(NO_GUARDO);
      setQuiero((current) => ({ ...current, [film.tmdbId]: !on }));
    });
  };
  const mover = (id: string, next: string[]) => {
    if (next === actual.current || sameOrder(next, actual.current)) return;
    setError(null);
    poner(next);
    setAviso(avisoDeLugar(known.get(id)?.name ?? "La película", next.indexOf(id) + 1));
    encolar(guardar);
  };
  const unLugar = (id: string, direction: "up" | "down") => mover(id, moverLugar(actual.current, actual.current.indexOf(id), direction));
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = actual.current.indexOf(String(active.id));
    const to = actual.current.indexOf(String(over.id));
    if (from >= 0 && to >= 0) mover(String(active.id), arrayMove(actual.current, from, to));
  };

  // The notice on the last film added stays a while after the last change, then goes.
  useEffect(() => {
    if (!ultima) return;
    const timer = window.setTimeout(() => setUltima(null), 10000);
    return () => window.clearTimeout(timer);
  }, [ultima, order]);
  // The strip and the column follow the end of the top: the next free place is always in view.
  const tira = useRef<HTMLOListElement>(null);
  const columna = useRef<HTMLOListElement>(null);
  const largo = order.length;
  useEffect(() => {
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    tira.current?.scrollTo({ left: tira.current.scrollWidth, behavior });
    columna.current?.scrollTo({ top: columna.current.scrollHeight, behavior });
  }, [largo]);

  const sinLugar = alAbrir.filter((film) => !inicial.includes(film.titleId));
  const porColocar = sinLugar.filter((film) => !order.includes(film.titleId)).length;
  const tuyas = sinLugar.filter((film) => coincide(film.name, query));
  const reciente = ultima && order.includes(ultima) ? known.get(ultima) : undefined;
  const cerrar = (
    <button type="button" onClick={onDone} aria-label="Cerrar" className={cn("cine-disco press-scale shrink-0", focusRing)}>
      <Icon d={CERRAR} className="size-[19px]" />
    </button>
  );
  return (
    <div className="lm-selector" data-no-sheet-drag data-lista="agregar">
      <p className="sr-only" aria-live="polite">
        {aviso}
      </p>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-5 px-4 pt-1 lg:px-7 lg:pt-[22px]">
          <div className="min-w-0 flex-1">
            <p className={eyebrow}>{mejorTitle(year)}</p>
            <h2 id={titleId} className="font-serif text-[1.6875rem] font-semibold leading-[1.1] tracking-[-0.022em] text-paper lg:text-[1.9375rem]">
              Agregar películas
            </h2>
          </div>
          <span className="lg:hidden">{cerrar}</span>
          <div className="mt-3.5 w-full lg:hidden">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold leading-5 text-paper">Tu top</p>
              <p className="text-sm leading-5 text-[#c4cad1] tabular-nums" aria-live="polite">
                {sigueEl(order.length)}
              </p>
            </div>
            <ol ref={tira} className="lm-riel -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-3 pt-[3px]" aria-label="Tu top hasta ahora" data-lista="tira">
              {order.map((id, index) => {
                const film = known.get(id);
                const nueva = nuevas.includes(id);
                return film ? (
                  <li key={id} className="relative shrink-0" data-tira={nueva ? "nueva" : "fija"}>
                    <Poster film={film} className={cn("h-[60px] w-10 rounded-[7px]", nueva ? "shadow-[0_0_0_2px_#fff]" : "shadow-[0_0_0_1px_rgb(255_255_255/0.16)]")} sizes="40px" />
                    <span className={cn("lm-chapa", nueva && "is-nueva")}>{index + 1}</span>
                    <span className="sr-only">{film.name}</span>
                  </li>
                ) : null;
              })}
              <li className="mejor-hueco grid h-[60px] w-10 shrink-0 place-items-center rounded-[7px] font-serif text-lg font-semibold text-paper tabular-nums" aria-label={`Lugar ${order.length + 1}, libre`}>
                {order.length + 1}
              </li>
            </ol>
          </div>
          <label className="lm-campo mt-2 w-full lg:mt-0 lg:w-[330px]">
            <Icon d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5" className="size-[19px] text-[#d5dae0]" width={1.9} />
            <span className="sr-only">Busca una película de {year}</span>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Busca una película de ${year}`} />
          </label>
        </div>

        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-0 overflow-y-auto overscroll-contain px-4 pb-24 pt-[18px] lg:px-7 lg:pb-8 lg:pt-[22px]" data-lista="rejilla">
            {tuyas.length > 0 ? (
              <section aria-label="Las viste, aún sin lugar" data-lista="vistas-sin-lugar">
                <div className="mb-2.5 flex items-baseline justify-between gap-3 lg:justify-start">
                  <h3 className={subtitulo}>Las viste, aún sin lugar</h3>
                  <p className="text-sm text-[#b4bbc3] tabular-nums">{porColocar}</p>
                </div>
                <ul className={rejilla}>
                  {tuyas.map((film) => {
                    const rank = order.indexOf(film.titleId) + 1;
                    return (
                      <Celda
                        key={film.titleId}
                        name={film.name}
                        posterPath={film.posterPath}
                        rank={rank}
                        nueva={nuevas.includes(film.titleId)}
                        vista
                        meta={metaCelda({ rank, rating: film.rating, vista: true, year })}
                        onTap={() => (rank > 0 ? quitar(film.titleId) : agregar(film))}
                      />
                    );
                  })}
                </ul>
              </section>
            ) : sinLugar.length === 0 && !query.trim() ? (
              <p className="text-sm leading-5 text-[#c4cad1] text-pretty">Ya colocaste todas las películas de {year} que has visto. Abajo hay más del año.</p>
            ) : null}
            <MasDelAno year={year} order={order} nuevas={nuevas} query={query} listed={tuyas.map((film) => film.titleId)} vistas={vistas} enCurso={enCurso} primera={tuyas.length === 0 && (sinLugar.length > 0 || query.trim() !== "")} onAdd={agregar} onLaVi={laVi} onQuitar={quitar} quiero={quiero} onQuiero={guardarEnQuieroVer} />
          </div>
          {reciente && ultima ? (
            <div className="absolute inset-x-3 bottom-2 z-10 lg:hidden">
              <div className="lm-aviso" role="status" data-lista="aviso-vista">
                <Poster film={reciente} className="h-11 w-[29px] rounded-md" sizes="29px" />
                <p className="min-w-0 flex-1 text-sm leading-[1.286] tabular-nums">
                  <strong className="block truncate font-semibold text-paper">{reciente.name}</strong>
                  <span className="text-paper">{esTuNumero(order.indexOf(ultima) + 1)}</span>
                </p>
                <button type="button" onClick={() => unLugar(ultima, "up")} disabled={order.indexOf(ultima) < 1} aria-label="Subir un lugar" className={cn("cine-disco press-scale shrink-0 disabled:opacity-40", focusRing)}>
                  <Icon d="M12 19V5M5.5 11.5 12 5l6.5 6.5" className="size-[19px]" />
                </button>
                <button type="button" onClick={() => quitar(ultima)} className={cn("cine-vidrio is-chico press-scale shrink-0", focusRing)}>
                  Deshacer
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-3 border-t border-white/10 px-4 pt-3 lg:hidden">
          <p className="min-w-0 flex-1 text-sm leading-[1.357] text-[#c4cad1] tabular-nums">
            <strong className="block text-base font-semibold leading-[1.312] text-paper" aria-live="polite">
              {yearTopCountLabel(order.length)}
            </strong>
            {error ? (
              <span className="text-[#f4d0c1]" role="alert">
                {error}
              </span>
            ) : (
              "Guardadas al tocarlas"
            )}
          </p>
          <button type="button" onClick={onDone} aria-disabled={cerrando || undefined} className={cn("cine-cristal press-scale min-w-[132px] shrink-0 aria-disabled:opacity-60", focusRing)}>
            {cerrando ? "Guardando…" : "Listo"}
          </button>
        </div>
      </div>

      <aside aria-labelledby={topId} className="hidden w-[364px] shrink-0 flex-col border-l border-white/10 bg-black/25 lg:flex" data-lista="tu-top">
        <div className="flex shrink-0 items-center gap-3 pb-3 pl-5 pr-4 pt-[22px]">
          <div className="min-w-0 flex-1">
            <h3 id={topId} className="font-serif text-2xl font-semibold leading-[1.1] tracking-[-0.022em] text-paper">
              Tu top
            </h3>
            <p className="text-sm leading-5 text-[#c4cad1] tabular-nums" aria-live="polite">
              {topSigue(order.length)}
            </p>
          </div>
          {cerrar}
        </div>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={order} strategy={verticalListSortingStrategy}>
            <ol ref={columna} className="lm-riel flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain px-3 pb-3" aria-label="Orden de tu top">
              {order.map((id, index) => {
                const film = known.get(id);
                return film ? <FilaTop key={id} film={film} rank={index + 1} nueva={nuevas.includes(id)} canUp={index > 0} canDown={index < order.length - 1} onMove={(direction) => unLugar(id, direction)} /> : null;
              })}
              <li className="flex min-h-[58px] shrink-0 items-center gap-2.5 py-1 pl-1 pr-1.5">
                <span className="w-[30px] shrink-0 text-center font-serif text-[1.375rem] font-semibold leading-none text-paper tabular-nums">{order.length + 1}</span>
                <span className="mejor-hueco block h-12 w-8 shrink-0 rounded-md" />
                <span className="text-sm leading-[1.286] text-[#c4cad1]">Tu siguiente lugar</span>
              </li>
            </ol>
          </SortableContext>
        </DndContext>
        <div className="flex shrink-0 flex-col gap-2.5 border-t border-white/10 px-5 pt-3.5">
          {error ? (
            <p className="text-sm leading-[1.357] text-[#f4d0c1]" role="alert">
              {error}
            </p>
          ) : (
            <p className="text-sm leading-[1.357] text-[#c4cad1]">Se guardan al tocarlas. Arrastra o usa las flechas para cambiar el orden.</p>
          )}
          <button type="button" onClick={onDone} aria-disabled={cerrando || undefined} className={cn("cine-cristal press-scale w-full aria-disabled:opacity-60", focusRing)}>
            {cerrando ? "Guardando…" : "Listo"}
          </button>
        </div>
      </aside>
    </div>
  );
};

const flecha = "grid h-11 w-[42px] place-items-center text-paper disabled:text-white/25";

/** A row of «Tu top» on a wide screen: one added on this visit moves with its arrows, the rest by the handle. */
const FilaTop = ({ film, rank, nueva, canUp, canDown, onMove }: { film: EditarFilm; rank: number; nueva: boolean; canUp: boolean; canDown: boolean; onMove: (direction: "up" | "down") => void }) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: film.titleId });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-fila={rank}
      data-nueva={nueva || undefined}
      className={cn("relative flex min-h-[58px] shrink-0 items-center gap-2.5 rounded-2xl py-1 pl-1 pr-1.5", nueva && "bg-white/[0.1] shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.6)]", isDragging && "z-30 bg-[#232a32] shadow-[0_22px_40px_-14px_#000]")}
    >
      <span className={cn("w-[30px] shrink-0 text-center font-serif text-[1.375rem] font-semibold leading-none tabular-nums", nueva || rank <= 3 ? "text-paper" : "text-[#aab1b9]")}>{rank}</span>
      <Poster film={film} className="h-12 w-8 rounded-md shadow-[0_0_0_1px_rgb(255_255_255/0.16)]" sizes="32px" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.9375rem] font-semibold leading-[19px] text-paper">{film.name}</span>
        {nueva ? <span className="block text-sm leading-[1.286] text-paper">Recién agregada</span> : null}
      </span>
      {nueva ? (
        <span className="flex h-11 shrink-0 items-center rounded-full border border-white/20 bg-white/[0.08]" role="group" aria-label={`Mover ${film.name}`}>
          <button type="button" onClick={() => onMove("up")} disabled={!canUp} aria-label="Subir un lugar" className={cn(flecha, "rounded-l-full", focusRing)}>
            <Icon d={ARRIBA} className="size-[19px]" />
          </button>
          <span className="h-[18px] w-px bg-white/[0.22]" aria-hidden="true" />
          <button type="button" onClick={() => onMove("down")} disabled={!canDown} aria-label="Bajar un lugar" className={cn(flecha, "rounded-r-full", focusRing)}>
            <Icon d={ABAJO} className="size-[19px]" />
          </button>
        </span>
      ) : (
        <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Arrastrar ${film.name}`} className={cn("grid size-11 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-[#8b939c] active:cursor-grabbing", focusRing)}>
          <Puntos />
        </button>
      )}
    </li>
  );
};

const Puntos = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-5">
    <circle cx="9" cy="6" r="1.6" />
    <circle cx="15" cy="6" r="1.6" />
    <circle cx="9" cy="12" r="1.6" />
    <circle cx="15" cy="12" r="1.6" />
    <circle cx="9" cy="18" r="1.6" />
    <circle cx="15" cy="18" r="1.6" />
  </svg>
);

const SKELETON_CELLS = 6;

/**
 * «Más de {año}» under the person's own films (FIL-I90-1): the year's films from the most popular
 * on, a TMDB page more each time the end comes into view. Grey posters while a page loads,
 * «Reintentar» when it fails.
 */
const MasDelAno = ({ year, order, nuevas, query, listed, vistas, enCurso, primera, onAdd, onLaVi, onQuitar, quiero, onQuiero }: { year: number; order: string[]; nuevas: string[]; query: string; listed: string[]; vistas: Record<number, string>; enCurso: number[]; primera: boolean; onAdd: (film: EditarFilm) => void; onLaVi: (film: MasDelAnoFilm) => void; onQuitar: (titleId: string) => void; quiero: Record<number, boolean>; onQuiero: (film: MasDelAnoFilm, on: boolean) => void }) => {
  const [films, setFilms] = useState<MasDelAnoFilm[]>([]);
  const [next, setNext] = useState<number | null>(1);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const load = useCallback(async () => {
    if (busy.current || next == null) return;
    busy.current = true;
    setLoading(true);
    setFailed(false);
    const result = await masDelAno(year, next).catch(() => null);
    busy.current = false;
    setLoading(false);
    if (!result || !result.ok) {
      setFailed(true);
      return;
    }
    setFilms((current) => sumarPagina(current, result.films));
    setNext(result.next);
  }, [year, next]);
  // Loads the first page, and the next whenever the end of the grid shows (the scrolling area is the root).
  useEffect(() => {
    const node = end.current;
    // While the person searches, the grid narrows by itself: it does not walk every page for them.
    if (!node || next == null || failed || query.trim() !== "") return;
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && void load(), { root: node.closest('[data-lista="rejilla"]'), rootMargin: "480px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [load, next, failed, films.length, query]);
  // Typing searches the whole year (FIL-I90-2), not only the pages loaded: a short pause, then TMDB.
  const text = query.trim();
  const [found, setFound] = useState<{ query: string; films: MasDelAnoFilm[] | null }>({ query: "", films: null });
  useEffect(() => {
    if (text === "") return;
    let stale = false;
    const timer = window.setTimeout(async () => {
      const result = await buscarDelAno(year, text).catch(() => null);
      if (!stale) setFound({ query: text, films: result && result.ok ? result.films : null });
    }, 300);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [year, text]);
  const searching = text !== "" && found.query !== text;
  // Until the search answers (or if it fails), the pages already loaded are narrowed by name.
  const source = text !== "" && found.query === text && found.films ? found.films : films.filter((film) => coincide(film.name, query));
  // A film the grid above already shows (seen and not placed) is not shown twice.
  const shown = source.filter((film) => !listed.includes(vistas[film.tmdbId] ?? film.titleId ?? ""));
  return (
    <section aria-labelledby="lm-mas" className={primera ? undefined : "mt-6"} data-lista="mas-del-ano">
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 lg:justify-start">
        <h3 id="lm-mas" className={subtitulo}>
          {text !== "" ? `Más de ${year} con ese nombre` : masDelAnoTitulo(year)}
        </h3>
        <p className="text-sm leading-[1.286] text-[#b4bbc3] lg:text-sm">Al tocarla queda como vista</p>
      </div>
      <ul className={rejilla}>
        {shown.map((film) => {
          const titleId = vistas[film.tmdbId] ?? film.titleId;
          const rank = titleId ? order.indexOf(titleId) + 1 : 0;
          const ocupada = enCurso.includes(film.tmdbId);
          const guardada = quiero[film.tmdbId] ?? film.enQuieroVer;
          return (
            <Celda
              key={film.tmdbId}
              name={film.name}
              posterPath={film.posterPath}
              rank={rank}
              nueva={titleId != null && nuevas.includes(titleId)}
              vista={titleId != null}
              ocupada={ocupada}
              meta={ocupada ? "Agregando…" : metaCelda({ rank, rating: null, vista: titleId != null, year: film.year })}
              quiero={titleId == null && !ocupada ? { on: guardada, onTap: () => onQuiero(film, !guardada) } : undefined}
              onTap={() => (titleId ? (rank > 0 ? onQuitar(titleId) : onAdd({ titleId, name: film.name, posterPath: film.posterPath, rating: null, meta: "Vista" })) : onLaVi(film))}
            />
          );
        })}
        {loading || searching
          ? Array.from({ length: SKELETON_CELLS }, (_, index) => (
              <li key={`gris-${index}`} aria-hidden="true" data-lista="celda-gris">
                <span className="block aspect-[2/3] rounded-[10px] bg-white/[0.08] motion-safe:animate-pulse" />
                <span className="mt-[9px] block h-3.5 w-4/5 rounded bg-white/[0.08] motion-safe:animate-pulse" />
                <span className="mt-1.5 block h-3 w-2/5 rounded bg-white/[0.06] motion-safe:animate-pulse" />
              </li>
            ))
          : null}
      </ul>
      {failed && text === "" ? (
        <div className="mt-4 flex items-center gap-3" role="alert">
          <p className="min-w-0 flex-1 text-sm text-[#c4cad1]">No pudimos cargar más películas.</p>
          <button type="button" onClick={() => void load()} className={cn("cine-vidrio is-chico press-scale shrink-0", focusRing)}>
            Reintentar
          </button>
        </div>
      ) : null}
      {text !== "" && !searching && shown.length === 0 ? <p className="mt-2 text-sm text-[#c4cad1]">No encontramos más películas de {year} con ese nombre.</p> : null}
      {text === "" && next == null && !loading && !failed ? <p className="mt-4 text-sm text-[#c4cad1]">Eso es todo lo de {year}.</p> : null}
      <div ref={end} aria-hidden="true" className="h-px" />
    </section>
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
      const result = await answerOr(() => saveYearTop(year, draft), (error) => ({ ok: false as const, error }));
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
        <p className="mt-1 text-sm text-fog">Arrastra, usa las flechas o toca un número y luego el lugar al que va. Los tres primeros son tu podio.</p>
      </header>
      <p className="mt-2 min-h-5 text-sm font-semibold text-paper" aria-live="polite" data-lista="aviso">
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
      {error ? <p className="pt-3 text-sm text-[#f4d0c1]" role="alert">{error}</p> : null}
      <div className="flex shrink-0 gap-2.5 pt-3">
        <button type="button" onClick={onCancel} className={cn("cine-vidrio press-scale flex-1", focusRing)}>
          Cancelar
        </button>
        <button type="button" onClick={save} disabled={pending} className={cn("cine-cristal press-scale flex-1 disabled:opacity-60", focusRing)}>
          {pending ? "Guardando…" : "Listo"}
        </button>
      </div>
    </div>
  );
};

const arrow = "grid h-11 w-10 place-items-center sm:w-11 text-paper disabled:text-white/25";

const Fila = ({ film, rank, lifted, picked, waiting, onNumber, podiumEnd, canUp, canDown, onMove }: { film: EditarFilm; rank: number; lifted: boolean; picked: boolean; waiting: boolean; onNumber: () => void; podiumEnd: boolean; canUp: boolean; canDown: boolean; onMove: (direction: "up" | "down") => void }) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: film.titleId });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-fila={rank}
      className={cn(
        "relative flex min-h-[76px] items-center gap-1.5 rounded-2xl border border-transparent py-1.5 pl-0.5 pr-1 sm:gap-2.5",
        podiumEnd && "mb-3",
        (lifted || isDragging || picked) && "border-white/50 bg-[#232a32]",
        isDragging && "z-30 shadow-[0_22px_40px_-14px_#000]",
      )}
    >
      <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Arrastrar ${film.name}`} className={cn("grid h-11 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-faint active:cursor-grabbing", focusRing)}>
        <Puntos />
      </button>
      <button
        type="button"
        onClick={onNumber}
        aria-pressed={picked}
        aria-label={picked ? `Número ${rank}: elige el lugar al que va ${film.name}` : waiting ? `Llevar aquí, al lugar ${rank}` : `Número ${rank}: toca para mover ${film.name}`}
        className={cn("grid h-11 min-w-[32px] shrink-0 place-items-center rounded-lg text-center font-serif text-[1.75rem] font-semibold leading-none tabular-nums", rank <= 3 ? "text-paper" : "text-[#aab1b9]", picked && "bg-white text-[#14181d]", waiting && !picked && "ring-1 ring-white/40", focusRing)}
      >
        {rank}
      </button>
      <Poster film={film} className="h-[63px] w-[42px] rounded-md" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 font-serif text-[0.9375rem] font-semibold leading-[1.18] text-paper [overflow-wrap:break-word] sm:text-base">{film.name}</span>
        <span className="truncate text-sm text-fog tabular-nums">{film.meta}</span>
      </span>
      <span className="flex h-11 shrink-0 items-center rounded-full border border-white/10 bg-white/[0.07]" role="group" aria-label={`Mover ${film.name}`}>
        <button type="button" onClick={() => onMove("up")} disabled={!canUp} aria-label="Subir un lugar" className={cn(arrow, "rounded-l-full", focusRing)}>
          <Icon d={ARRIBA} className="size-[19px]" />
        </button>
        <span className="h-[18px] w-px bg-white/[0.16]" aria-hidden="true" />
        <button type="button" onClick={() => onMove("down")} disabled={!canDown} aria-label="Bajar un lugar" className={cn(arrow, "rounded-r-full", focusRing)}>
          <Icon d={ABAJO} className="size-[19px]" />
        </button>
      </span>
    </li>
  );
};
