"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/Button";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { platformOf, type PersonStatusOf } from "@/components/tmdb-search/PersonCareer";
import { backToClass, BackTo } from "@/components/tmdb-search/PersonHero";
import type { SearchRowWiring } from "@/components/tmdb-search/SearchResultRow";
import { OpeningLight } from "@/components/tmdb-search/OpeningLight";
import { useHoldMenu } from "@/components/tmdb-search/useHoldMenu";
import { BookmarkIcon, CheckIcon, SortIcon } from "@/components/watchlist/icons";
import { cn } from "@/lib/cn";
import { formatStarScore } from "@/lib/labels";
import {
  careerKey,
  careerWall,
  isShort,
  WALL_FILTER_LABEL,
  WALL_FILTERS,
  WALL_SORT_LABEL,
  type CareerFilm,
  type WallFilter,
  type WallSort,
} from "@/lib/person-career";
import type { FilmographyEntry } from "@/lib/person-filmography";
import { releaseDateLabel } from "@/lib/person-view";
import { focusRing } from "@/lib/ui";

const WallPoster = ({ film, today, statusOf, rows }: { film: CareerFilm; today: string; statusOf: PersonStatusOf; rows: SearchRowWiring }) => {
  const { entry, upcoming } = film;
  const { titleId, status } = statusOf(entry);
  const facts = rows.factsFor?.(entry) ?? null;
  const where = platformOf(facts);
  const rating = status === "watched" ? (facts?.watched?.rating ?? null) : null;
  const when = upcoming ? (entry.date ? releaseDateLabel(entry.date, today) : "Sin fecha") : entry.year;
  const { ref, holdProps } = useHoldMenu(entry, rows.onMenu);
  const label = [
    entry.name,
    when,
    status === "watched" ? (rating !== null ? `vista, tu nota ${formatStarScore(rating)}` : "vista") : status === "watchlist" ? "en Quiero ver" : null,
    where ? `en ${where.name}` : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <Link
      ref={ref}
      href={rows.hrefFor(entry, titleId)}
      prefetch={false}
      aria-label={label}
      data-nav-anchor={`persona:${careerKey(entry)}`}
      {...holdProps}
      onClick={() => rows.onOpen(entry)}
      className={cn("press-scale flex min-w-0 flex-col gap-[7px] rounded-[10px] select-none [-webkit-touch-callout:none]", focusRing)}
    >
      <span className="relative block rounded-[10px] shadow-[0_0_0_1px_rgb(255_255_255/0.09)]">
        <span className="block overflow-hidden rounded-[10px]">
          <PosterImage name={entry.name} posterPath={entry.posterPath} sizes="(min-width: 64rem) 160px, (min-width: 40rem) 20vw, 30vw" responsive />
        </span>
        <OpeningLight />
        {where?.platform ? (
          <span className="absolute top-[7px] right-[7px] overflow-hidden rounded-[7px] shadow-[0_0_0_1.5px_rgb(14_17_20/0.9)]">
            <PlatformLogo platform={where.platform} size={24} className="rounded-[7px]" />
          </span>
        ) : null}
      </span>
      <span className="flex items-center justify-between gap-1 text-sm leading-[1.125rem] text-paper/75">
        <span>{when}</span>
        {rating !== null ? (
          <span className="font-semibold text-star">★ {formatStarScore(rating)}</span>
        ) : status === "watched" ? (
          <span className="text-paper">Vista</span>
        ) : status === "watchlist" ? (
          <span className="text-paper">
            <BookmarkIcon size={16} />
          </span>
        ) : null}
      </span>
    </Link>
  );
};

const Nothing = ({ title, description, action }: { title: string; description: string; action?: ReactNode }) => (
  <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
    <h3 className="font-serif text-2xl leading-tight font-semibold text-balance text-paper">{title}</h3>
    <p className="max-w-sm text-[0.9375rem] leading-relaxed text-paper/75">{description}</p>
    {action}
  </div>
);

const SortSheet = ({
  open,
  onClose,
  sort,
  sorts,
  onSort,
  shorts,
  shortCount,
  released,
  onShorts,
  total,
}: {
  open: boolean;
  onClose: () => void;
  sort: WallSort;
  sorts: WallSort[];
  onSort: (sort: WallSort) => void;
  shorts: boolean;
  shortCount: number;
  released: number;
  onShorts: (on: boolean) => void;
  total: number;
}) => (
  <Sheet open={open} onClose={onClose} label="Ordenar">
    <div className="flex justify-center pt-2.5">
      <SheetHandle className="mb-0" />
    </div>
    <div className="min-h-0 overflow-y-auto px-5 pt-3 pb-1">
      <h3 className="pb-2 font-serif text-[1.625rem] leading-tight font-semibold text-paper">Ordenar</h3>
      <div role="radiogroup" aria-label="Ordenar por">
        {sorts.map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={sort === value}
            onClick={() => onSort(value)}
            className={cn(
              "flex min-h-12 w-full items-center justify-between gap-3 border-b border-white/10 text-left text-base",
              sort === value ? "font-semibold text-paper" : "text-paper/80",
              focusRing,
            )}
          >
            {WALL_SORT_LABEL[value]}
            {sort === value ? <CheckIcon size={18} /> : null}
          </button>
        ))}
      </div>
      {shortCount > 0 ? (
        <button
          type="button"
          role="switch"
          aria-checked={shorts}
          onClick={() => onShorts(!shorts)}
          className={cn("mt-3.5 flex min-h-14 w-full items-center justify-between gap-4 text-left", focusRing)}
        >
          <span>
            <span className="block text-base text-paper">Incluir cortos</span>
            <span className="block text-sm text-paper/75">
              {shortCount} de sus {released} películas
            </span>
          </span>
          {/* The house switch (Perfil's): clear when off, white when on. */}
          <span className={cn("vidrio relative inline-flex h-7 w-12 shrink-0 items-center", shorts && "vidrio-elegido")} aria-hidden="true">
            <span
              className={cn(
                "inline-block size-[1.375rem] rounded-full shadow transition-transform duration-[var(--duration-hover)] ease-[var(--ease-out)]",
                shorts ? "translate-x-[1.4375rem] bg-[#14181d]" : "translate-x-[0.1875rem] bg-paper",
              )}
            />
          </span>
        </button>
      ) : null}
      <Button type="button" size="lg" onClick={onClose} className="press-scale mt-5 w-full">
        {total === 1 ? "Ver 1 título" : `Ver ${total} títulos`}
      </Button>
    </div>
  </Sheet>
);

type WallChoice = { filter: WallFilter; sort: WallSort | null; shorts: boolean };

/** What was chosen on each person's wall, for «atrás» from a ficha (this visit only). */
const choices = new Map<string, WallChoice>();

/** «Ver las N» opens on the N: the filter and the shorts start over, the order stays as you left it. */
export const enterWall = (id: string) => {
  const left = choices.get(id);
  if (left) {
    choices.set(id, { ...left, filter: "all", shorts: true });
  }
};

/** «Ver las N»: every poster of the work, your platforms first. */
export const PersonWall = ({
  id,
  title,
  personName,
  films,
  others,
  today,
  hasPlatforms,
  statusOf,
  rows,
  onBack,
  extra,
}: {
  id: string;
  title: string;
  personName: string;
  films: readonly CareerFilm[];
  others: readonly FilmographyEntry[];
  today: string;
  hasPlatforms: boolean;
  statusOf: PersonStatusOf;
  rows: SearchRowWiring;
  onBack: () => void;
  extra?: ReactNode;
}) => {
  const [choice, setChoice] = useState<WallChoice>(() => choices.get(id) ?? { filter: "all", sort: null, shorts: true });
  const [sorting, setSorting] = useState(false);
  const choose = (patch: Partial<WallChoice>) => {
    const next = { ...choice, ...patch };
    setChoice(next);
    choices.set(id, next);
  };
  const { filter, shorts } = choice;
  const factsOf = (entry: FilmographyEntry) => rows.factsFor?.(entry) ?? null;
  const sort = choice.sort ?? (hasPlatforms ? "mine" : "recent");
  const wall = careerWall(films, { filter, sort, shorts, statusOf: (entry) => statusOf(entry).status, factsOf });
  const sorts: WallSort[] = [
    ...(hasPlatforms ? (["mine"] as const) : []),
    "recent",
    "oldest",
    "imdb",
    ...(films.some((film) => factsOf(film.entry)?.affinity) ? (["taste"] as const) : []),
  ];
  const released = films.filter((film) => !film.upcoming && film.entry.kind === "MOVIE");
  // The user's platforms are always offered; the other chips only when they hold something.
  const chips = WALL_FILTERS.filter((value) => value === "all" || value === "mine" || value === filter || wall.counts[value] > 0);

  return (
    <div className="persona-wall">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onBack} aria-label={`Volver a ${personName}`} className={backToClass}>
          <BackTo label={personName} />
        </button>
        {films.length > 1 ? (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setSorting(true)}
            className={cn("vidrio press-scale inline-flex h-11 items-center gap-2 px-4 text-sm font-semibold", focusRing)}
          >
            <SortIcon />
            Ordenar
          </button>
        ) : null}
      </div>
      <h2 className="font-serif text-4xl leading-none font-semibold tracking-[-0.025em] text-balance text-paper sm:text-6xl">{title}</h2>
      {films.length > 0 ? (
        <div className="persona-chips" role="group" aria-label="Mostrar">
          {chips.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => choose({ filter: value })}
              className={cn(
                "vidrio press-scale h-11 shrink-0 px-4 text-sm font-semibold whitespace-nowrap",
                filter === value && "vidrio-elegido",
                focusRing,
              )}
            >
              {WALL_FILTER_LABEL[value]}
              {value === "mine" && !hasPlatforms ? null : <span className="font-normal"> {wall.counts[value]}</span>}
            </button>
          ))}
        </div>
      ) : null}

      {films.length === 0 ? null : filter === "mine" && !hasPlatforms ? (
        <Nothing
          title="Aún no eliges tus plataformas"
          description="Dinos cuáles tienes y aquí verás solo lo que puedes ver hoy."
          action={
            <Button href="/perfil#plataformas" variant="secondary">
              Elegir mis plataformas
            </Button>
          }
        />
      ) : wall.total === 0 ? (
        filter === "mine" ? (
          wall.checking > 0 ? (
            <Nothing title="Buscando en tus plataformas…" description="Un momento: revisamos dónde está cada título." />
          ) : (
            <Nothing title="Hoy no hay nada en tus plataformas" description="Rentar o comprar no cuenta: solo lo incluido en tu suscripción." />
          )
        ) : (
          <Nothing title="Nada por aquí" description="Prueba con otro filtro." />
        )
      ) : (
        wall.sections.map((section) => (
          <section key={section.title ?? "all"} aria-label={section.title ?? WALL_FILTER_LABEL[filter]} className="space-y-3">
            {section.title ? <h3 className="px-0.5 text-base leading-snug font-semibold text-paper">{section.title}</h3> : null}
            <ul className="persona-grid">
              {section.films.map((film) => (
                <li key={careerKey(film.entry)}>
                  <WallPoster film={film} today={today} statusOf={statusOf} rows={rows} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {others.length > 0 ? extra : null}
      <SortSheet
        open={sorting}
        onClose={() => setSorting(false)}
        sort={sort}
        sorts={sorts}
        onSort={(value) => choose({ sort: value })}
        shorts={shorts}
        shortCount={released.filter((film) => isShort(film.entry, factsOf)).length}
        released={released.length}
        onShorts={(on) => choose({ shorts: on })}
        total={wall.total}
      />
    </div>
  );
};
