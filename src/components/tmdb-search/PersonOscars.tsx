"use client";

import Link from "next/link";
import { useState } from "react";
import { PosterImage } from "@/components/PosterImage";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { personaDiscClass } from "@/components/tmdb-search/PersonHero";
import { CloseIcon } from "@/components/watchlist/icons";
import { cn } from "@/lib/cn";
import { oscarFilms, type OscarFilm } from "@/lib/person-career";
import { oscarNominationsLine, oscarsHeader, type PersonOscars as PersonOscarsData } from "@/lib/person-oscars";
import { previewFichaHref } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

const FilmAwards = ({ film, onOpen }: { film: OscarFilm; onOpen: () => void }) => (
  <li className="flex gap-3.5 border-b border-white/8 py-4 last:border-0">
    <span className="w-[3.25rem] shrink-0 self-start overflow-hidden rounded-md">
      {film.title ? <PosterImage name={film.title} posterPath={film.posterPath} sizes="52px" tmdbSize="w185" /> : null}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-base leading-snug font-semibold text-paper">
        {film.title && film.tmdbId ? (
          <Link href={previewFichaHref("MOVIE", film.tmdbId)} prefetch={false} onClick={onOpen} className={cn("rounded-sm hover:text-star", focusRing)}>
            {film.title}
          </Link>
        ) : (
          (film.title ?? "Premio a su carrera")
        )}
        <span className="font-normal text-paper/68"> · {film.year}</span>
      </span>
      {film.awards.map((award) => (
        <span key={award.key} className="mt-1 flex justify-between gap-3 text-[0.9375rem] leading-snug text-paper/85">
          <span className="min-w-0">{award.categoryEs}</span>
          <span className={cn("shrink-0", award.won ? "font-semibold text-star" : "text-paper/68")}>{award.won ? "Ganó" : "Nominada"}</span>
        </span>
      ))}
    </span>
  </li>
);

/** The person's own Óscar in one gold line; each film and category lives in its sheet (FIL-99). */
export const PersonOscars = ({ oscars }: { oscars: PersonOscarsData }) => {
  const [open, setOpen] = useState(false);
  const header = oscarsHeader(oscars);
  const won = oscars.wins.length > 0;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={cn("press-scale inline-flex min-h-11 items-center gap-2 rounded-full text-[0.9375rem] font-semibold text-star", focusRing)}
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 4h8v6a4 4 0 0 1-8 0Z" />
          <path d="M8 6H4.5A3.5 3.5 0 0 0 8 10M16 6h3.5A3.5 3.5 0 0 1 16 10M12 14v5M8.5 20h7" />
        </svg>
        {won ? header.wins : oscarNominationsLine(oscars.nominations)}
        {won && header.nominations ? <span className="font-normal text-star/85">{header.nominations}</span> : null}
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Sus Óscar" panelClassName="persona-sheet">
        <div className="flex justify-center pt-2.5">
          <SheetHandle className="mb-0" />
        </div>
        <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-1">
          <h3 className="font-serif text-[1.4375rem] leading-tight font-semibold text-paper">
            {won ? (
              <>
                <span className="text-star">{header.wins}</span>
                {header.nominations ? `, ${header.nominations}` : null}
              </>
            ) : (
              oscarNominationsLine(oscars.nominations)
            )}
          </h3>
          <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar" className={personaDiscClass}>
            <CloseIcon size={16} />
          </button>
        </div>
        <ul className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-2" data-no-sheet-drag>
          {oscarFilms(oscars).map((film) => (
            <FilmAwards key={film.key} film={film} onOpen={() => setOpen(false)} />
          ))}
        </ul>
      </Sheet>
    </>
  );
};
