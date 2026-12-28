"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from "react";
import { CHAINS } from "@/components/cine/CinemaBadge";
import { CineAvatar, CineFilmLink, CineIcon, PosterWash, SaveButton } from "@/components/cine/CineUi";
import { cineLinkClass } from "@/components/cine/CineParts";
import { HorariosSheet } from "@/components/cine/HorariosSheet";
import { PosterImage } from "@/components/PosterImage";
import type { CineCard } from "@/lib/cine-page";
import { dateBlock, weekdayName, weeksInTheaters } from "@/lib/cine-core";
import { castLine, historyLabel, type CineFace } from "@/lib/cine-people";
import { useVisita } from "@/components/cine/useVisita";
import { cn } from "@/lib/cn";
import { buildPersonSearchHref } from "@/lib/person-filmography";
import { focusRing } from "@/lib/ui";

/** A drag this long changes the ticket. */
const SWIPE_PX = 36;

/** The ticket on screen, kept in the page's own history entry: Back from a ficha finds it again (FIL-151). */
const TICKET_KEY = "cineBoleto";

const createTicketMemory = () => {
  let read = false;
  let ticket: string | null = null;
  return {
    subscribe: () => () => {},
    getSnapshot: () => {
      if (!read) {
        read = true;
        const saved = (window.history.state as Record<string, unknown> | null)?.[TICKET_KEY];
        ticket = typeof saved === "string" ? saved : null;
      }
      return ticket;
    },
    getServerSnapshot: () => null,
  };
};

const directorsOf = (film: CineCard) =>
  film.directors
    .slice(0, 2)
    .map((director) => director.name)
    .join(" y ");

const PersonLink = ({ face, children, className }: { face: CineFace; children: ReactNode; className?: string }) => (
  <Link
    href={buildPersonSearchHref({ personId: face.id, role: face.role === "director" ? "director" : "reparto", name: face.name })}
    prefetch={false}
    className={cn("press-scale flex items-center", className, focusRing)}
  >
    {children}
  </Link>
);

/**
 * «En cartelera» (FIL-100): one ticket at a time, lit by its own poster. On a phone the next ones
 * lean in from the sides; on a wide screen the ticket lies down and a row under it picks the film.
 */
export const Cartelera = ({ films: initial, total, today, header }: { films: CineCard[]; total: number; today: string; header: ReactNode }) => {
  // Saving a film refreshes the page's data: the tickets keep the order they arrived in.
  const films = useVisita("boletos", initial);
  const [memory] = useState(createTicketMemory);
  const remembered = useSyncExternalStore(memory.subscribe, memory.getSnapshot, memory.getServerSnapshot);
  const [picked, setActive] = useState<number | null>(null);
  const active = picked ?? Math.max(0, films.findIndex((item) => item.catalogId === remembered));
  const [horarios, setHorarios] = useState(false);
  const start = useRef<number | null>(null);
  const swiped = useRef(false);
  const count = films.length;
  const film = films[active]!;
  const go = (index: number) => setActive((index + count) % count);
  // On every render: changing the year of «Lo mejor» gives the page a new history entry.
  useEffect(() => {
    const state = window.history.state as Record<string, unknown> | null;
    if (state && (state[TICKET_KEY] ?? films[0]!.catalogId) !== film.catalogId) {
      window.history.replaceState({ ...state, [TICKET_KEY]: film.catalogId }, "");
    }
  });

  const onPointerDown = (event: PointerEvent) => {
    start.current = event.clientX;
    swiped.current = false;
  };
  const onPointerUp = (event: PointerEvent) => {
    const from = start.current;
    start.current = null;
    if (from == null || count < 2 || Math.abs(event.clientX - from) <= SWIPE_PX) {
      return;
    }
    swiped.current = true;
    go(active + (event.clientX < from ? 1 : -1));
  };

  const all = (
    <Link href="/cine/cartelera" className={cineLinkClass}>
      {total > 1 ? `Ver las ${total} en cartelera` : "Ver la cartelera"} <CineIcon name="right" className="size-4" />
    </Link>
  );
  const date = dateBlock(film.mxReleaseDate);
  const cast = castLine(film.castNames);

  return (
    <section aria-label="En cartelera" className="relative" data-cine="cartelera">
      <div aria-hidden="true" className="cine-ambiente">
        {films.map((item, index) => (
          <PosterWash key={item.catalogId} film={item} eager={index === 0} className={cn("is-pagina", index !== active && "opacity-0")} />
        ))}
      </div>

      <div className="relative flex items-end justify-between gap-4">
        {header}
        <div className="hidden lg:block">{all}</div>
      </div>

      {/* Phone and tablet */}
      <div className="lg:hidden">
        <div
          role="group"
          aria-roledescription="carrusel"
          aria-label="Boletos en cartelera"
          className="cine-carrusel"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          // The browser would drag the poster image and cancel the swipe.
          onDragStart={(event) => event.preventDefault()}
          onPointerCancel={() => {
            start.current = null;
          }}
          onClickCapture={(event) => {
            if (swiped.current) {
              swiped.current = false;
              event.preventDefault();
              event.stopPropagation();
            }
          }}
        >
          {films.map((item, index) => {
            let offset = index - active;
            if (offset > count / 2) offset -= count;
            if (offset < -count / 2) offset += count;
            const far = Math.abs(offset);
            const day = dateBlock(item.mxReleaseDate);
            const face = (
              <span className="cine-boleto">
                <span className="cine-boleto-arte">
                  <PosterImage name={item.name} posterPath={item.posterPath} ratio="fill" responsive sizes="300px" priority={far === 0 && index === 0} />
                </span>
                <span className="cine-boleto-pie">
                  <PosterWash film={item} eager={index === 0} className="is-pie" />
                  <span className="relative min-w-0 flex-1">
                    <span className="line-clamp-2 font-serif text-[23px] font-semibold leading-[1.08] tracking-[-0.02em]">{item.name}</span>
                    {item.directors.length > 0 ? (
                      <span className="mt-1.5 line-clamp-2 text-[min(0.875rem,4.4vw)] leading-[1.214] text-[#dfe3e7]">De {directorsOf(item)}</span>
                    ) : null}
                  </span>
                  <span className="cine-boleto-fecha">
                    <span>Desde</span>
                    <strong>{day.day}</strong>
                    <span>{day.month}</span>
                  </span>
                </span>
              </span>
            );
            const style = {
              transform: `translateX(${offset * (far > 1 ? 250 : 276)}px) translateY(${far ? 18 : 0}px) rotate(${Math.sign(offset) * 4 * Math.min(far, 1.5)}deg) scale(${far ? 0.9 : 1})`,
              zIndex: 10 - far,
              opacity: far > 1 ? 0 : 1,
              filter: far ? "brightness(.5)" : undefined,
            };
            return (
              <div key={item.catalogId} className="cine-carrusel-lugar" style={style} inert={far > 1}>
                {far === 0 ? (
                  <CineFilmLink film={item} className="block rounded-3xl" draggable={false}>
                    {face}
                  </CineFilmLink>
                ) : (
                  <button type="button" onClick={() => go(index)} aria-label={`Ver el boleto de ${item.name}`} className={cn("block rounded-3xl text-left", focusRing)}>
                    {face}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {count > 1 ? (
          <div aria-hidden="true" className="relative flex h-[5px] justify-center gap-[5px]">
            {films.map((item, index) => (
              <span key={item.catalogId} className={cn("inicio-rail-dot", index === active && "is-on")} />
            ))}
          </div>
        ) : null}

        <div className="relative mx-auto mt-3.5 max-w-md" aria-live="polite">
          {film.known?.history ? (
            <PersonLink face={film.known} className="min-h-[58px] gap-3 px-1">
              <CineAvatar face={film.known} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold leading-[1.312] tracking-[-0.01em]">{film.known.name}</span>
                <span className="block text-sm leading-[1.286] tabular-nums text-[#c4cad1]">{historyLabel(film.known.history)}</span>
              </span>
              <CineIcon name="right" className="size-[17px] text-[#8a929b]" />
            </PersonLink>
          ) : (
            <p className="grid min-h-[58px] place-items-center text-center text-sm text-[#c4cad1]">{cast ?? weeksInTheaters(film.mxReleaseDate, today)}</p>
          )}
          <div className="mt-3.5 flex gap-2.5">
            <SaveButton film={film} className="flex-1 !px-3" />
            <button type="button" aria-haspopup="dialog" onClick={() => setHorarios(true)} className={cn("cine-vidrio press-scale", focusRing)}>
              Horarios
            </button>
          </div>
          <div className="flex justify-center pt-1">{all}</div>
        </div>
      </div>

      {/* Wide screens */}
      <div className="relative mt-[22px] hidden lg:block">
        <div className="cine-ancho-sombra">
          <div className="cine-ancho">
            {films.map((item, index) => (
              <PosterWash key={item.catalogId} film={item} className={cn("is-ancho", index !== active && "opacity-0")} />
            ))}
            <CineFilmLink film={film} label={`Ficha de ${film.name}`} className="relative block overflow-hidden">
              {films.map((item, index) => (
                <span key={item.catalogId} className={cn("cine-funde absolute inset-0", index !== active && "opacity-0")}>
                  <PosterImage name="" posterPath={item.posterPath} ratio="fill" responsive sizes="288px" />
                </span>
              ))}
            </CineFilmLink>
            <div className="relative flex min-w-0 flex-col justify-center px-9 py-8">
              <p className="text-sm font-semibold uppercase leading-5 tracking-[0.16em] text-[#dfe3e7]">{weeksInTheaters(film.mxReleaseDate, today)}</p>
              <h2 className={cn("mt-3 text-balance font-serif font-semibold leading-none tracking-[-0.03em]", film.name.length > 28 ? "text-[40px]" : "text-[58px]")}>{film.name}</h2>
              {film.genres.length > 0 ? <p className="mt-4 text-base">{film.genres.join(" · ")}</p> : null}
              <p className="mt-1.5 text-[15px] leading-[23px] text-[#d3d8dd]">
                {film.directors.length > 0 ? <span className="block">Dirige {directorsOf(film)}</span> : null}
                {castLine(film.castNames, 3)}
              </p>
              {film.known?.history ? (
                <PersonLink face={film.known} className="mt-[18px] min-h-14 max-w-full gap-3.5 self-start">
                  <CineAvatar face={film.known} size={48} />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold leading-5">{film.known.name}</span>
                    <span className="block text-sm leading-[1.286] tabular-nums text-[#dfe3e7]">{historyLabel(film.known.history)}</span>
                  </span>
                </PersonLink>
              ) : null}
              <div className="mt-[22px] flex flex-wrap gap-3">
                <SaveButton film={film} />
                <CineFilmLink film={film} className="cine-vidrio press-scale">
                  Ver ficha
                </CineFilmLink>
              </div>
            </div>
            <div className="cine-ancho-talon">
              <p className="flex flex-col items-center leading-none">
                <span className="cine-rotulo">Desde el {weekdayName(film.mxReleaseDate)}</span>
                <span className="mt-1.5 font-serif text-[112px] font-semibold leading-[0.95] tracking-[-0.05em] tabular-nums">{date.day}</span>
                <span className="cine-rotulo text-[15px] leading-[22px]">{date.month}</span>
              </p>
              <div className="w-full">
                <p className="text-center text-sm text-[#d3d8dd]">Ver horarios en</p>
                <div className="mt-2 flex flex-col gap-2">
                  {CHAINS.map((chain) => (
                    <a key={chain.name} href={chain.now} target="_blank" rel="noopener" className={cn("cine-vidrio is-chico press-scale", focusRing)}>
                      {chain.name} <CineIcon name="out" className="size-[15px]" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
        {count > 1 ? (
          <div role="group" aria-label="Elige una película en cartelera" className="mt-[18px] grid grid-cols-5 gap-2">
            {films.map((item, index) => (
              <button
                key={item.catalogId}
                type="button"
                aria-pressed={index === active}
                onClick={() => go(index)}
                className={cn(
                  "press-scale flex min-w-0 items-center gap-3 rounded-2xl border p-2 text-left",
                  index === active ? "border-white/20 bg-white/10" : "border-transparent hover:bg-white/5",
                  focusRing,
                )}
              >
                <span className="cine-poster h-[78px] w-[52px]">
                  <PosterImage name="" posterPath={item.posterPath} ratio="fill" tmdbSize="w185" sizes="52px" />
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 text-[15px] font-medium leading-[19px]">{item.name}</span>
                  <span className="mt-[3px] block text-sm leading-[1.214] text-[#c4cad1]">{weeksInTheaters(item.mxReleaseDate, today).replace(" en cines", "")}</span>
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <HorariosSheet open={horarios} onClose={() => setHorarios(false)} mxReleaseDate={film.mxReleaseDate} titleName={film.name} />
    </section>
  );
};
