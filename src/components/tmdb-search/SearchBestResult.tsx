"use client";

import Link from "next/link";
import { useRef } from "react";
import { PosterImage } from "@/components/PosterImage";
import { OpeningLight } from "@/components/tmdb-search/OpeningLight";
import { SharedPoster } from "@/components/SharedPoster";
import { MatchText, SearchFactsBlock, SearchOriginalTitle } from "@/components/tmdb-search/SearchPosterTile";
import { searchPosterKey, type SearchRowStatus, type SearchRowWiring } from "@/components/tmdb-search/SearchResultRow";
import { useHoldMenu } from "@/components/tmdb-search/useHoldMenu";
import { BookmarkIcon, CheckIcon, EyeIcon } from "@/components/watchlist/icons";
import { cn } from "@/lib/cn";
import { markMatch } from "@/lib/search-match";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import { diaryDayLabel } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

type SearchBestResultProps = {
  result: TmdbCatalogResult;
  titleId: string | null;
  status: SearchRowStatus;
  rows: SearchRowWiring;
  query: string;
};

/**
 * «Mejor resultado» (FIL-I98): when one title clearly answers what was typed, it opens the wall as
 * a glass card lit by its own poster, with all its data, the platform it streams on and the two
 * things you do with a title without opening it. The poster and the title still open the ficha.
 */
export const SearchBestResult = ({ result, titleId, status, rows, query }: SearchBestResultProps) => {
  const posterRef = useRef<HTMLSpanElement>(null);
  const { ref, holdProps } = useHoldMenu(result, (held, anchor, via) =>
    rows.onMenu(held, posterRef.current?.getBoundingClientRect() ?? anchor, via),
  );
  const facts = rows.factsFor?.(result) ?? null;
  const log = rows.logFor?.(result) ?? null;
  const saving = rows.savingFor?.(result) ?? null;
  const watched = status === "watched";
  const inWatchlist = status === "watchlist";
  const canRemove = inWatchlist && Boolean(rows.onRemoveWatchlist);
  const watchlistOff = watched || (inWatchlist && !canRemove);
  const watchedOff = log ? log.logged : watched;

  return (
    <article className="buscar-mejor buscar-entra p-3.5" data-search-best={`${result.kind}:${result.tmdbId}`}>
      {result.posterPath ? (
        <span aria-hidden="true" className="cine-luz">
          <PosterImage name="" posterPath={result.posterPath} ratio="fill" tmdbSize="w185" sizes="185px" />
        </span>
      ) : null}
      <Link
        ref={ref}
        href={rows.hrefFor(result, titleId)}
        prefetch={false}
        data-search-row={`${result.kind}:${result.tmdbId}`}
        onClick={() => rows.onOpen(result)}
        {...holdProps}
        className={cn("group flex min-w-0 items-start gap-3.5 rounded-xl select-none [-webkit-touch-callout:none]", focusRing)}
      >
        <span ref={posterRef} className="buscar-poster w-28 shrink-0">
          <SharedPoster titleId={searchPosterKey(result, titleId)}>
            {result.posterPath ? (
              <PosterImage name={result.name} posterPath={result.posterPath} sizes="112px" responsive priority />
            ) : (
              <span className="buscar-sin-poster" aria-hidden="true">
                {result.name}
              </span>
            )}
          </SharedPoster>
          <OpeningLight />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold leading-5 text-paper/75">Mejor resultado</span>
          <span className="mt-1 line-clamp-3 font-serif text-[23px] leading-7 tracking-[-0.015em] text-pretty break-words text-paper">
            <MatchText parts={markMatch(result.name, query)} />
          </span>
          <SearchOriginalTitle result={result} query={query} className="mt-0.5 font-serif text-sm leading-[1.286] text-paper/80" />
          <SearchFactsBlock result={result} facts={facts} className="mt-1.5" />
        </span>
      </Link>
      <div className="mt-3.5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2.5 sm:max-w-md">
        <button
          type="button"
          className={cn("cine-cristal is-buscar press-scale", focusRing)}
          aria-pressed={inWatchlist}
          aria-disabled={watchlistOff || undefined}
          disabled={saving !== null}
          data-best-action="watchlist"
          onClick={() => {
            if (watchlistOff) {
              return;
            }
            if (inWatchlist) {
              rows.onRemoveWatchlist?.(result);
            } else {
              rows.onAdd?.(result, "watchlist");
            }
          }}
        >
          {inWatchlist ? <BookmarkIcon size={18} /> : <PlusIcon />}
          <span className="truncate">{inWatchlist ? "En Quiero ver" : "Quiero ver"}</span>
        </button>
        <button
          type="button"
          className={cn("cine-cristal is-buscar press-scale", focusRing)}
          aria-pressed={watchedOff}
          aria-disabled={watchedOff || undefined}
          disabled={saving !== null || Boolean(log?.pending)}
          aria-label={log ? `${log.logged ? "Registrada" : "Registrar vista"} · ${diaryDayLabel(log.date)}` : undefined}
          data-best-action="watched"
          onClick={() => {
            if (watchedOff) {
              return;
            }
            if (log) {
              log.onLog();
            } else {
              rows.onAdd?.(result, "watched");
            }
          }}
        >
          {log || watched ? <CheckIcon size={18} /> : <EyeIcon size={18} />}
          <span className="truncate">
            {log ? (log.logged ? "Registrada" : "Registrar vista") : watched ? "La viste" : "Vi esto"}
          </span>
        </button>
      </div>
    </article>
  );
};

const PlusIcon = () => (
  <svg viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);
