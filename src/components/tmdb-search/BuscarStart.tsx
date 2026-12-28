"use client";

import Image from "next/image";
import Link from "next/link";
import { EmptyState } from "@/components/EmptyState";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import type { StartArrival, StartDirector } from "@/lib/buscar-start";
import { EMPTY_BUSCAR_HISTORY, hasBuscarHistory, type BuscarHistory as BuscarHistoryData } from "@/lib/history/types";
import { groupByDecade, type DecadeTitle } from "@/lib/decades";
import { BuscarHistory } from "@/components/tmdb-search/history/BuscarHistory";
import { ARRIVAL_POSTER, DecadeExplorer, PosterWall, useNewArrivals } from "@/components/tmdb-search/BuscarStartExtras";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/cn";
import { staggerStyle } from "@/lib/motion";
import { buildPersonSearchHref, type PersonSearchContext } from "@/lib/person-filmography";
import { tmdbProfileUrl } from "@/lib/tmdb-images";
import { diaryDayLabel, ownedFichaHref } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

type BuscarStartProps = {
  recents: string[];
  /** Start rows (FIL-I21-8): always shown when they have data, with or without recents. */
  directors?: StartDirector[];
  arrivals?: StartArrival[];
  /** «Explora por década» (FIL-I46-4). */
  decades?: DecadeTitle[];
  /** «Tu historial» (FIL-IDEA44): three rows on top of the start rows; not in Diario mode. */
  history?: BuscarHistoryData;
  onPickRecent: (query: string) => void;
  onClearRecents: () => void;
  /** Diario mode (FIL-I22-3): the day being logged (null = today); undefined outside Diario. */
  logDate?: string | null;
  /** The chip and the Diario day a person opened from here keeps. */
  search?: PersonSearchContext;
};

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

/** Round photo, or the initials on glass when TMDB has none. */
const DirectorFace = ({ director, priority = false }: { director: StartDirector; priority?: boolean }) => {
  const src = tmdbProfileUrl(director.profilePath);
  return (
    <span className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-chrome ring-1 ring-white/15 shadow-[0_12px_26px_-14px_rgb(0_0_0/0.9)] transition-[box-shadow] duration-[var(--duration-hover)] ease-[var(--ease-out)] group-hover:ring-accent/60">
      {src ? (
        <Image src={src} alt="" fill sizes="64px" className="object-cover" unoptimized priority={priority} />
      ) : (
        <span className="font-serif text-xl text-paper/80">{initialsOf(director.name)}</span>
      )}
    </span>
  );
};

/**
 * Buscar (Todos) before typing: recent searches on this device, then «Directores de tus
 * favoritas» and «Llegó a tu plataforma» as start rows (FIL-I21-8). The empty card only when
 * none of the three has anything to show.
 */
export const BuscarStart = ({ recents, directors = [], arrivals = [], decades = [], history = EMPTY_BUSCAR_HISTORY, onPickRecent, onClearRecents, logDate, search }: BuscarStartProps) => {
  const logging = logDate !== undefined;
  const showHistory = !logging && hasBuscarHistory(history);
  if (!showHistory && recents.length === 0 && directors.length === 0 && arrivals.length === 0 && (logging || decades.length === 0)) {
    return logging ? (
      <EmptyState
        variant="buscar"
        title={`Busca lo que viste el ${diaryDayLabel(logDate)}`}
        description="Escribe el título y toca el check de la fila: la vista se registra ese día en tu Diario."
      />
    ) : (
      // A new account (FIL-I81-4): one card that says what «Tu historial» will hold.
      <BuscarHistory history={history} />
    );
  }

  return (
    <div className="relative isolate space-y-8">
      {logging ? null : <PosterWall arrivals={arrivals} shelf={groupByDecade(decades)[0]?.titles} />}
      {logging ? (
        <p className="font-serif text-xl text-paper">Busca lo que viste el {diaryDayLabel(logDate)}</p>
      ) : null}
      {logging ? null : <BuscarHistory history={history} />}
      {recents.length > 0 ? (
        <section aria-labelledby="buscar-recientes" className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 id="buscar-recientes" className="text-[11px] font-medium uppercase tracking-[0.2em] text-mist">
              Recientes
            </h2>
            <button
              type="button"
              onClick={onClearRecents}
              // A 44 px box around a small word (FIL-I22-5); the negative margin keeps the baseline where it was.
              className={cn("-my-3 -mr-2 flex h-11 items-center rounded-md px-2 text-xs text-fog hover:text-paper", focusRing)}
            >
              Borrar
            </button>
          </div>
          <ul className="flex flex-wrap gap-2">
            {recents.map((query, index) => (
              <li key={query} className="stagger-in min-w-0" style={staggerStyle(index)}>
                <button
                  type="button"
                  onClick={() => onPickRecent(query)}
                  className={cn(
                    "press-scale flex h-10 max-w-full items-center gap-2 rounded-full border border-line bg-surface/70 px-4 text-sm text-paper",
                    "transition-[border-color,background-color] duration-[var(--duration-hover)] ease-[var(--ease-out)] hover:border-white/40",
                    focusRing,
                  )}
                >
                  <svg viewBox="0 0 24 24" className="size-3.5 shrink-0 text-mist" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="8" />
                    <path d="M12 8v4l3 2" />
                  </svg>
                  <span className="truncate">{query}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {directors.length > 0 ? <FavoriteDirectors directors={directors} search={search} /> : null}
      {arrivals.length > 0 ? <PlatformArrivalsRow arrivals={arrivals} logDate={logDate} /> : null}
      {logging || decades.length === 0 ? null : <DecadeExplorer titles={decades} />}
    </div>
  );
};

/** «Llegó a tu plataforma»: Quiero ver titles that just reached one of your platforms, one tap to the ficha. */
export const PlatformArrivalsRow = ({ arrivals, logDate }: { arrivals: StartArrival[]; logDate?: string | null }) => {
  const fresh = useNewArrivals(arrivals.map((arrival) => arrival.titleId));
  return (
  <section aria-labelledby="buscar-llegadas" className="space-y-3">
    <h2 id="buscar-llegadas" className="text-[11px] font-medium uppercase tracking-[0.2em] text-mist">
      Llegó a tu plataforma
    </h2>
    <ul className="rail rail-fade -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {arrivals.map((arrival, index) => (
        <li key={arrival.titleId} className="person-card-in w-[6.25rem] shrink-0" style={staggerStyle(index)}>
          <Link
            href={ownedFichaHref(arrival.titleId, logDate === undefined ? null : { date: logDate })}
            className={cn("group press-scale flex flex-col gap-2 rounded-2xl p-1 text-left", focusRing)}
          >
            <span className="relative block overflow-hidden rounded-xl ring-1 ring-white/10">
              <PosterImage name={arrival.name} posterPath={arrival.posterPath} sizes={ARRIVAL_POSTER.sizes} tmdbSize={ARRIVAL_POSTER.tmdbSize} className="rounded-xl" />
              {/* First sight of an arrival on this device: «Ya en …» drops onto the poster once (FIL-I46-4). */}
              {fresh.has(arrival.titleId) ? (
                <span className="arrival-ribbon" aria-hidden="true">
                  Ya en {PLATFORM_SERVICE_LABEL[arrival.platform]}
                </span>
              ) : null}
              <span className="absolute right-1.5 top-1.5">
                <PlatformLogo platform={arrival.platform} size={20} className="rounded-[5px] shadow-[0_2px_8px_rgba(0,0,0,0.4)] ring-1 ring-white/25" />
              </span>
            </span>
            <span className="line-clamp-2 text-xs leading-snug text-paper">{arrival.name}</span>
            <span className="-mt-1.5 truncate text-[11px] text-mist">{PLATFORM_SERVICE_LABEL[arrival.platform]}</span>
          </Link>
        </li>
      ))}
    </ul>
  </section>
  );
};

/** The Director tab before typing: the directors of your favorites, one tap to their filmography. */
export const FavoriteDirectors = ({ directors, search }: { directors: StartDirector[]; search?: PersonSearchContext }) => (
  <section aria-labelledby="buscar-directores" className="space-y-3">
    <h2 id="buscar-directores" className="text-[11px] font-medium uppercase tracking-[0.2em] text-mist">
      Directores de tus favoritas
    </h2>
    <ul className="rail rail-fade -mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {directors.map((director, index) => (
        <li key={director.id} className="person-card-in w-[5.5rem] shrink-0" style={staggerStyle(index)}>
          <Link
            href={buildPersonSearchHref({ personId: director.id, role: "director", name: director.name, ...search })}
            className={cn("group press-scale flex flex-col items-center gap-2 rounded-2xl px-1 py-1.5 text-center", focusRing)}
          >
            {/* The first faces are the start page's LCP (FIL-I44-20). */}
            {index === 0 ? (
              // The top director wears a slowly turning ring of light (FIL-I46-4).
              <span className="director-ring">
                <DirectorFace director={director} priority />
              </span>
            ) : (
              <DirectorFace director={director} priority={index < 8} />
            )}
            <span className="line-clamp-2 text-xs leading-snug text-paper">{director.name}</span>
            <span className="-mt-1.5 text-[11px] text-mist">
              {director.count === 1 ? "1 favorita" : `${director.count} favoritas`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  </section>
);
