"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PosterImage } from "@/components/PosterImage";
import { ARRIVAL_POSTER } from "@/components/tmdb-search/BuscarStartExtras";
import { watchedDayLabel, watchedForKind } from "@/lib/history/watched-view";
import type { RecentWatch } from "@/lib/history/types";
import { cn } from "@/lib/cn";
import { ratingToStars } from "@/lib/labels";
import { staggerStyle } from "@/lib/motion";
import { parseSearchKind } from "@/lib/search-session";
import { focusRing } from "@/lib/ui";

/**
 * «Lo último que viste» (FIL-I81-4): the 15 newest Diario entries, newest first, each with its day
 * and the person's rating, one tap to their ficha, and «Ver Diario» to the whole diary. Buscar's
 * Películas and Series chips (kept in `?tipo=`) narrow it. Nothing is removed from here: a watch
 * is the Diario's to edit. Hidden while it has nothing (or nothing of the chosen kind).
 */
export const WatchedRow = ({ watched }: { watched: RecentWatch[] }) => {
  const kind = parseSearchKind(useSearchParams()?.get("tipo") ?? undefined);
  const shown = watchedForKind(watched, kind);
  if (shown.length === 0) {
    return null;
  }
  return (
    <section data-history="vistas" id="buscar-historial-visto" aria-labelledby="buscar-historial-visto-titulo" className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 id="buscar-historial-visto-titulo" className="text-[11px] font-medium uppercase tracking-[0.2em] text-mist">
          Lo último que viste
        </h2>
        <Link
          href="/diario"
          // A 44 px box around a small link; the negative margin keeps the baseline (as «Borrar»).
          className={cn("-my-3 -mr-2 flex h-11 items-center rounded-md px-2 text-xs text-fog hover:text-paper", focusRing)}
        >
          Ver Diario
        </Link>
      </div>
      <ul className="rail rail-fade -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {shown.map((item, index) => {
          const stars = ratingToStars(item.rating);
          return (
            <li key={item.titleId} className="person-card-in w-[6.25rem] shrink-0" style={staggerStyle(index)}>
              <Link href={`/titulos/${item.titleId}`} className={cn("group press-scale flex flex-col gap-1.5 rounded-2xl p-1 text-left", focusRing)}>
                <span className="relative block overflow-hidden rounded-xl ring-1 ring-white/10">
                  <PosterImage name={item.name} posterPath={item.posterPath} sizes={ARRIVAL_POSTER.sizes} tmdbSize={ARRIVAL_POSTER.tmdbSize} className="rounded-xl" />
                </span>
                <span className="line-clamp-2 text-xs leading-snug text-paper">{item.name}</span>
                <span className="flex items-center justify-between gap-1 text-[11px]">
                  <time dateTime={item.watchedAt} className="truncate uppercase tracking-[0.06em] text-mist">
                    {watchedDayLabel(item.watchedAt)}
                  </time>
                  <span className="shrink-0 text-star" aria-label={stars == null ? "Sin calificación" : `${stars} estrellas`}>
                    {stars == null ? <span className="text-mist">—</span> : `★ ${stars.toFixed(1)}`}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
