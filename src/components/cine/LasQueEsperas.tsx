"use client";

import Link from "next/link";
import { useState } from "react";
import { cineLinkClass } from "@/components/cine/CineParts";
import { HorariosSheet } from "@/components/cine/HorariosSheet";
import { CineFilmLink, CineHeading, CineIcon, FaceLine, PosterWash } from "@/components/cine/CineUi";
import { TeAvisamos } from "@/components/cine/TeAvisamos";
import { useVisita } from "@/components/cine/useVisita";
import { PosterImage } from "@/components/PosterImage";
import type { CineCard } from "@/lib/cine-page";
import { daysUntilPremiere, formatLongDay, weeksInTheaters } from "@/lib/cine-core";
import { shortDirectorName } from "@/lib/cine-directors";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** A long word sets the size: it has to fit whole beside the poster. */
const longestWord = (name: string) => Math.max(...name.split(/\s+/u).map((word) => word.length));

/** What the stub says: the days left, or that it is already in theaters. */
const cuenta = (film: CineCard, today: string) => {
  const days = daysUntilPremiere(film.mxReleaseDate, today);
  return film.status === "now" || days <= 0 ? { now: true, big: "Ya", unit: "en cines" } : { now: false, big: String(days), unit: days === 1 ? "día" : "días" };
};

const Grande = ({ film, today }: { film: CineCard; today: string }) => {
  const { now, big, unit } = cuenta(film, today);
  const when = now ? weeksInTheaters(film.mxReleaseDate, today) : formatLongDay(film.mxReleaseDate);
  return (
    <CineFilmLink film={film} className="cine-espera press-scale">
      <PosterWash film={film} className="is-tarjeta" />
      <span className="cine-espera-cuerpo">
        <span className="cine-espera-arte">
          <PosterImage name="" posterPath={film.posterPath} ratio="fill" sizes="192px" />
        </span>
        <span className="min-w-0 py-3 pr-4 lg:pr-5">
          <span className="cine-rotulo">{now ? "Ya puedes ir" : "La próxima"}</span>
          <span className={cn("mt-1 line-clamp-3 font-serif font-semibold leading-none tracking-[-0.02em]", film.name.length > 16 || longestWord(film.name) > 8 ? "text-[25px] xl:text-[42px]" : "text-[38px] xl:text-[56px]")}>{film.name}</span>
          {film.face ? <FaceLine face={film.face} className="mb-3.5 mt-3 lg:my-[18px] lg:text-sm" /> : <span className="block h-3" />}
          {now ? null : <TeAvisamos film={film} />}
        </span>
      </span>
      <span className="cine-espera-talon">
        <span className="flex items-baseline gap-2 lg:flex-col lg:items-center">
          <span className="font-serif text-[50px] font-semibold leading-none tracking-[-0.04em] tabular-nums lg:text-[124px] lg:leading-[0.9]">{big}</span>
          <span className="text-[17px] font-medium">{unit}</span>
        </span>
        <span className="text-sm text-[#dfe3e7]">{when}</span>
      </span>
    </CineFilmLink>
  );
};

const Chica = ({ film, today }: { film: CineCard; today: string }) => {
  const { now, big, unit } = cuenta(film, today);
  const director = film.directors[0];
  return (
    <CineFilmLink film={film} className={cn("cine-mini press-scale", now && "is-ya")}>
      <PosterWash film={film} className="is-tarjeta" />
      <span className="cine-poster cine-mini-arte">
        <PosterImage name="" posterPath={film.posterPath} ratio="fill" tmdbSize="w185" sizes="64px" />
      </span>
      <span className="relative min-w-0">
        <span className={cn("line-clamp-3 font-serif font-semibold tracking-[-0.02em]", film.name.length > 11 || longestWord(film.name) > 8 ? "text-[15px] leading-[17px]" : "text-[17px] leading-[19px]")}>{film.name}</span>
        <span className="mt-[5px] block whitespace-nowrap text-sm font-semibold leading-[1.214] tabular-nums text-[#e6e9ec]">{now ? "Ya en cines" : `${big} ${unit}`}</span>
        {director ? <span className="mt-0.5 block truncate text-sm leading-4 text-[#c4cad1]">{shortDirectorName(director.name)}</span> : null}
      </span>
    </CineFilmLink>
  );
};

/** The small one on a wide screen: a ticket too, with its own stub. */
const Boletito = ({ film, today }: { film: CineCard; today: string }) => {
  const [horarios, setHorarios] = useState(false);
  const { now, big, unit } = cuenta(film, today);
  const director = film.directors[0];
  return (
    <>
      <div className={cn("cine-boletito press-scale", now && "is-ya")}>
        <PosterWash film={film} className="is-tarjeta" />
        <span className="cine-boletito-arte">
          <PosterImage name="" posterPath={film.posterPath} ratio="fill" sizes="99px" />
        </span>
        <div className="flex min-w-0 flex-col items-start justify-center gap-[3px] pl-3.5 pr-2.5">
          {/* The link covers the ticket; «Ver horarios» sits above that layer. */}
          <CineFilmLink film={film} className="cine-casa-enlace">
            <span className="line-clamp-2 font-serif text-xl font-semibold leading-[1.1] tracking-[-0.02em]">{film.name}</span>
          </CineFilmLink>
          <span className="text-sm leading-[1.214] text-[#dfe3e7]">{now ? weeksInTheaters(film.mxReleaseDate, today) : formatLongDay(film.mxReleaseDate)}</span>
          {director ? <span className="max-w-full truncate text-sm leading-[1.214] text-[#b4bbc3]">De {director.name}</span> : null}
          {now ? (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`Ver horarios de ${film.name}`}
              onClick={() => setHorarios(true)}
              className={cn("relative z-[2] -mb-2 inline-flex min-h-8 items-center gap-1 text-sm font-semibold text-[#e6e9ec] hover:text-white", focusRing)}
            >
              Ver horarios <CineIcon name="out" className="size-3.5" />
            </button>
          ) : (
            <span className="mt-[5px]">
              <TeAvisamos film={film} />
            </span>
          )}
        </div>
        <span className="cine-boletito-talon">
          <span className="font-serif text-[40px] font-semibold leading-none tracking-[-0.02em] tabular-nums">{big}</span>
          <span className="mt-[3px] text-sm font-medium">{unit}</span>
        </span>
      </div>
      {now ? <HorariosSheet open={horarios} onClose={() => setHorarios(false)} mxReleaseDate={film.mxReleaseDate} titleName={film.name} /> : null}
    </>
  );
};

/** From Quiero ver: the next premiere as a big ticket that counts the days, and two more. */
const LasQueEsperas = ({ films, today }: { films: CineCard[]; today: string }) => {
  if (films.length === 0) {
    return null;
  }
  // `films` comes in theaters first; the big one is the next to open.
  const lead = films.find((film) => film.status === "upcoming") ?? films[0]!;
  const rest = films.filter((film) => film !== lead).slice(0, 2);
  return (
    <section aria-labelledby="esperas-h" data-cine="esperas">
      <CineHeading id="esperas-h" title="Las que esperas" aside="De tu Quiero ver">
        <Link href="/watchlist" className={cineLinkClass}>
          Ver todas <CineIcon name="right" className="size-4" />
        </Link>
      </CineHeading>
      <div className={cn("mt-4 grid gap-3 lg:mt-[22px] lg:gap-5", rest.length > 0 && "lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]")}>
        <Grande film={lead} today={today} />
        {rest.length > 0 ? (
          <ul className={cn("grid gap-3 lg:grid-cols-1 lg:gap-6", rest.length > 1 && "grid-cols-2")}>
            {rest.map((film) => (
              <li key={film.catalogId} className="min-w-0">
                <div className="lg:hidden">
                  <Chica film={film} today={today} />
                </div>
                <div className="hidden lg:block">
                  <Boletito film={film} today={today} />
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
};

/**
 * The premieres you had in Quiero ver when Cine opened (FIL-151). Saving another one refreshes the
 * page's data; a section that appears or grows above would push away the poster under the finger.
 */
export const Esperas = ({ films: arrived, today, invite }: { films: CineCard[]; today: string; invite: boolean }) => {
  const films = useVisita("esperas", arrived);
  return films.length > 0 ? <LasQueEsperas films={films} today={today} /> : invite ? <EsperasVacias /> : null;
};

/** No cartelera and nothing saved: what this section will do, and the way to start. */
const EsperasVacias = () => (
  <section aria-labelledby="esperas-h" data-cine="esperas" className="mx-auto w-full max-w-md">
    <CineHeading id="esperas-h" title="Las que esperas" />
    <p className="vidrio-panel mt-3.5 px-4 py-6 text-pretty text-sm leading-5 text-[#dfe3e7]">
      Guarda un estreno en Quiero ver y aquí verás cuántos días le faltan.
    </p>
    <Link href="/buscar" className={cn("cine-cristal press-scale mt-4 w-full", focusRing)}>
      <CineIcon name="search" /> Buscar un estreno
    </Link>
  </section>
);
