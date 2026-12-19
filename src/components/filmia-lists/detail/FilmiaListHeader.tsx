import type { ReactNode } from "react";
import { ClampedDescription } from "@/components/filmia-lists/detail/ClampedDescription";
import { cn } from "@/lib/cn";
import { attributionLabel, initials } from "@/lib/filmia-lists/core";
import type { FilmiaListView } from "@/lib/filmia-lists/read";
import { tmdbPosterUrl } from "@/lib/tmdb-images";
import { focusRing } from "@/lib/ui";

/**
 * FIL-I82-2 · the top of a Filmia list: who said it (initials, never a photo), the source with its
 * link, or «Selección de Filmia», and how many they saw. FIL-90 · a hero for the phone: the list's
 * own posters, blurred, behind a glass top bar (`nav`), the title and one short line that never
 * wraps («5 películas · 1 vista» with a ring).
 */
export const FilmiaListHeader = ({ list, nav }: { list: FilmiaListView; nav?: ReactNode }) => {
  const said = list.source === "DIJO" && list.saidBy;
  const total = list.items.length;
  const seen = Math.min(list.seenCount, total);
  const posters = list.items
    .map((item) => tmdbPosterUrl(item.posterPath, "w185"))
    .filter((url): url is string => Boolean(url))
    .slice(0, 6);
  return (
    <header data-part="filmia-list-header" className="relative isolate -mx-4 -mt-6 px-4 pt-6 pb-1 sm:mx-0 sm:mt-0 sm:px-0 sm:pt-0">
      {/* The list's posters, blurred: the hero is the list itself. On the phone the whole page shares
          one light instead, from the film in the middle of the strip (FilmiaFichas). */}
      {posters.length ? (
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 hidden h-[22rem] overflow-hidden sm:block [mask-image:linear-gradient(to_bottom,#000_60%,transparent)] sm:-inset-x-8 sm:-top-8 sm:h-[calc(100%+2.5rem)] sm:rounded-t-[2rem]">
          <div className="absolute inset-0 grid gap-1 opacity-75 blur-2xl saturate-[1.5]" style={{ gridTemplateColumns: `repeat(${posters.length}, minmax(0, 1fr))` }}>
            {posters.map((url) => (
              // eslint-disable-next-line @next/next/no-img-element -- a blurred colour wash, not content
              <img key={url} src={url} alt="" className="h-full w-full scale-125 object-cover" />
            ))}
          </div>
          <div className="absolute inset-0 bg-gradient-to-b from-canvas/10 via-canvas/55 to-canvas" />
        </div>
      ) : null}

      {nav ? <div className="mb-6 flex items-center justify-between gap-3">{nav}</div> : null}

      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cn("grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold", said ? "bg-white/15 text-paper" : "bg-accent text-ink")}
        >
          {said ? initials(list.saidBy!) : "F"}
        </span>
        <p className="truncate text-[11px] font-semibold tracking-[0.16em] text-paper/80 uppercase">{attributionLabel(list)}</p>
      </div>
      <h1 className="mt-2.5 font-serif text-[2rem] leading-[1.02] tracking-[-0.015em] text-paper [text-wrap:balance] sm:text-6xl">{list.name}</h1>
      {list.description ? <ClampedDescription text={list.description} className="mt-2.5 max-w-xl sm:mt-3" /> : null}

      <div className="mt-3 flex items-center gap-3 text-[13px] text-fog sm:mt-4">
        <span className="flex items-center gap-2 whitespace-nowrap" data-part="filmia-list-seen">
          <ProgressRing value={total ? seen / total : 0} />
          <span className="tabular-nums">
            <span className="font-semibold text-paper">{seen}</span> de {total} vistas
          </span>
        </span>
        {said && list.sourceName && list.sourceUrl ? (
          <>
            <span aria-hidden className="size-1 shrink-0 rounded-full bg-white/25" />
            <a href={list.sourceUrl} target="_blank" rel="noopener noreferrer" className={cn("truncate underline decoration-white/25 underline-offset-2 hover:text-paper", focusRing)}>
              {list.sourceName}
            </a>
          </>
        ) : null}
      </div>
    </header>
  );
};

const ProgressRing = ({ value }: { value: number }) => {
  const r = 7;
  const c = 2 * Math.PI * r;
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 18 18" className="-rotate-90">
      <circle cx="9" cy="9" r={r} fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="2.5" />
      <circle cx="9" cy="9" r={r} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value)} />
    </svg>
  );
};
