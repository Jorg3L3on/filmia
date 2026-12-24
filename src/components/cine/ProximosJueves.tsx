"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { BellButton, CineFilmLink, CineHeading, CineIcon, FaceLine } from "@/components/cine/CineUi";
import { cineLinkClass } from "@/components/cine/CineParts";
import { weekAnchor } from "@/components/cine/CineSections";
import { useRailFade } from "@/components/cine/useRailFade";
import { PosterImage } from "@/components/PosterImage";
import type { CineCard } from "@/lib/cine-page";
import { countdownLabel, dateBlock, formatShortDay, ticketStub, type PremiereWeek } from "@/lib/cine-core";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** One line that slides through the coming Thursdays, each with its posters under the date. */
export const ProximosJueves = ({ weeks: initial, today, horizonYear }: { weeks: PremiereWeek<CineCard>[]; today: string; horizonYear: string }) => {
  const [weeks] = useState(initial);
  const railRef = useRef<HTMLOListElement>(null);
  useRailFade(railRef);
  const slide = (direction: 1 | -1) => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    railRef.current?.scrollBy({ left: direction * 640, behavior: still ? "auto" : "smooth" });
  };
  return (
    <section aria-labelledby="jueves-h" data-cine="jueves">
      <CineHeading id="jueves-h" title="Próximos jueves" aside="El día que cambia la cartelera">
        <Link href="/cine/proximamente" className={cineLinkClass}>
          Ver todo<span className="hidden lg:inline"> hasta {horizonYear}</span> <CineIcon name="right" className="size-4" />
        </Link>
        <span className="hidden gap-2.5 lg:flex">
          <button type="button" onClick={() => slide(-1)} aria-label="Jueves anteriores" className={cn("cine-disco press-scale", focusRing)}>
            <CineIcon name="left" />
          </button>
          <button type="button" onClick={() => slide(1)} aria-label="Jueves siguientes" className={cn("cine-disco press-scale", focusRing)}>
            <CineIcon name="right" />
          </button>
        </span>
      </CineHeading>
      <ol ref={railRef} className="rail cine-fade cine-jueves">
        {weeks.map((week) => {
          const { day, month } = dateBlock(week.lead);
          const { weekday } = ticketStub(week.lead);
          const falta = countdownLabel(week.lead, today);
          return (
            <li key={week.week} className="shrink-0 snap-start">
              <h3 className="flex items-center gap-2.5">
                <span className="font-serif text-[50px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{day}</span>
                <span>
                  <span className="cine-rotulo text-[13px] !text-accent-hover">
                    {month}
                    {weekday === "JUE" ? null : <span className="normal-case tracking-normal"> · {weekday.toLowerCase()}</span>}
                  </span>
                  <span className="block text-[13px] font-normal leading-[17px] tabular-nums text-[#c4cad1]">{falta}</span>
                </span>
              </h3>
              <span aria-hidden="true" className="cine-hilo" />
              <ul className="flex gap-3.5">
                {week.items.map((film) => (
                  <li key={film.catalogId} className="w-[158px] lg:w-[196px]">
                    <div className="relative">
                      <CineFilmLink film={film} label={film.name} className="cine-poster block aspect-[2/3] w-full !rounded-[14px]">
                        <PosterImage name={film.name} posterPath={film.posterPath} ratio="fill" sizes="(min-width: 1024px) 196px, 158px" />
                      </CineFilmLink>
                      <BellButton film={film} />
                    </div>
                    <h4 className="mt-3 line-clamp-2 font-serif text-lg font-semibold leading-[21px] tracking-[-0.02em]">{film.name}</h4>
                    {film.face ? <FaceLine face={film.face} className="mt-1.5" /> : null}
                    {film.mxReleaseDate === week.lead ? null : (
                      <p className="mt-1.5 text-[13px] leading-[17px] text-[#c4cad1]">
                        {ticketStub(film.mxReleaseDate).weekday.toLowerCase()} {formatShortDay(film.mxReleaseDate)}
                      </p>
                    )}
                  </li>
                ))}
                {week.more > 0 ? (
                  <li className="w-[92px]">
                    <Link
                      href={`/cine/proximamente#${weekAnchor(week.week)}`}
                      aria-label={`${week.more} más esa semana`}
                      className={cn("grid h-[237px] place-items-center content-center gap-0.5 rounded-[14px] border border-dashed border-white/20 text-center text-sm text-[#c4cad1] lg:h-[294px]", focusRing)}
                    >
                      <span className="font-serif text-2xl font-semibold text-paper">+{week.more}</span>
                      más
                    </Link>
                  </li>
                ) : null}
              </ul>
            </li>
          );
        })}
      </ol>
    </section>
  );
};
