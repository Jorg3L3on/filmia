import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { attributionLabel, initials, seenLabel } from "@/lib/filmia-lists/core";
import type { FilmiaListView } from "@/lib/filmia-lists/read";
import { focusRing } from "@/lib/ui";

/**
 * FIL-I82-2 · the top of a Filmia list: who said it (initials, never a photo), the source with its
 * link, or «Selección de Filmia», and «Has visto N de M». FIL-90 · tighter: back and «Seguir» share
 * the first row (`nav`), and who made it and what they saw are one quiet line with a thin bar.
 */
export const FilmiaListHeader = ({ list, nav }: { list: FilmiaListView; nav?: ReactNode }) => {
  const said = list.source === "DIJO" && list.saidBy;
  const total = list.items.length;
  const seen = Math.min(list.seenCount, total);
  return (
    <header data-part="filmia-list-header" className="flex flex-col gap-3">
      {nav ? <div className="mb-2 flex items-center justify-between gap-3">{nav}</div> : null}
      <p className="text-[11px] font-semibold tracking-[0.18em] text-accent uppercase">
        Lista de Filmia<span className="text-fog"> · {total === 1 ? "1 película" : `${total} películas`}</span>
      </p>
      <h1 className="font-serif text-[2rem] leading-[1.05] text-paper [text-wrap:balance] sm:text-5xl">{list.name}</h1>
      {list.description ? <p className="max-w-2xl text-[15px] leading-relaxed text-fog sm:text-base">{list.description}</p> : null}
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold", said ? "bg-white/10 text-paper" : "bg-accent text-ink")}
          >
            {said ? initials(list.saidBy!) : "F"}
          </span>
          <span className="truncate text-paper">{attributionLabel(list)}</span>
        </span>
        {said && list.sourceName && list.sourceUrl ? (
          <a href={list.sourceUrl} target="_blank" rel="noopener noreferrer" className={cn("text-fog underline decoration-white/25 underline-offset-2 hover:text-paper", focusRing)}>
            {list.sourceName}
          </a>
        ) : null}
        <span aria-hidden className="text-white/20">
          ·
        </span>
        <span className="flex items-center gap-2 text-fog" data-part="filmia-list-seen">
          <span className="tabular-nums">{seenLabel(seen, total)}</span>
          <span aria-hidden className="relative h-1 w-14 overflow-hidden rounded-full bg-white/10">
            <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${total ? (seen / total) * 100 : 0}%` }} />
          </span>
        </span>
      </div>
    </header>
  );
};
