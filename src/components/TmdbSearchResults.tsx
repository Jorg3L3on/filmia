"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { SearchResultsSkeleton } from "@/components/PageSkeletons";
import { SearchBestResult } from "@/components/tmdb-search/SearchBestResult";
import { SearchPeopleRow } from "@/components/tmdb-search/SearchPeopleRow";
import { SearchPosterTile } from "@/components/tmdb-search/SearchPosterTile";
import type { SearchRowWiring } from "@/components/tmdb-search/SearchResultRow";
import { WatchlistCountTicker } from "@/components/watchlist/WatchlistCountTicker";
import { cn } from "@/lib/cn";
import { useSearchPeopleRow } from "@/components/tmdb-search/useSearchPeopleRow";
import type { PersonHit } from "@/lib/person-filmography";
import { pickClearWinner } from "@/lib/search-match";
import type { SearchKind } from "@/lib/search-session";
import { focusRing } from "@/lib/ui";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import type { TmdbCatalogEntry } from "@/lib/tmdb-search-catalog";
import { tmdbCatalogKey } from "@/lib/tmdb-search-catalog";

type TmdbSearchResultsProps = {
  results: TmdbCatalogResult[];
  catalog: Map<string, TmdbCatalogEntry>;
  isSearching: boolean;
  hasSearched: boolean;
  error: string | null;
  rows: SearchRowWiring;
  onRetry?: () => void;
  /** Paging (FIL-I22-4): the chip in force, titles loaded (every kind), titles TMDB has, and the next page. */
  kind?: SearchKind;
  loadedCount?: number;
  total?: number;
  canLoadMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  /** «Si no aparece, prueba…», shown next to the button at the end of the list. */
  hint?: ReactNode;
  /** The words searched (the empty state offers to drop a trailing year). */
  query?: string;
  /** Empty state (FIL-I22-5): the same words under the «Persona» chip, or without the year. */
  onSearchPeople?: () => void;
  onDropYear?: (query: string) => void;
  /** The user picked streaming platforms: «Mis plataformas» is offered (FIL-I98). */
  hasPlatforms?: boolean;
  /** «Todos»: the people whose name matches come as a row of faces after the titles; a tap opens one. */
  onOpenPerson?: (person: PersonHit) => void;
  /** A person the page already shows above the results (the director suggestion): not repeated in the row. */
  personAbove?: number;
};

/** The wall deals its posters 40 ms apart, 12 at most; a page loaded later deals again from its first. */
const SEARCH_PAGE_SIZE = 20;
const dealStyle = (index: number) => ({ "--stagger": Math.min(index % SEARCH_PAGE_SIZE, 11) }) as CSSProperties;

/** «Interestelar 2014» → the year to drop, if any. */
export const trailingYear = (query: string) => /\s\d{4}$/.test(query.trim()) ? query.trim().slice(0, -4).trim() : null;

const emptyChipClass = cn(
  "press-scale tab-transition inline-flex h-10 items-center rounded-full border border-white/12 bg-white/[0.06] px-4 text-sm font-medium text-paper hover:border-accent/40 hover:bg-white/10",
  focusRing,
);

/**
 * Buscar's results as a wall of posters (FIL-I98). When one title clearly answers what was typed
 * it opens the wall as the «Mejor resultado» card; the rest are three posters a row on a phone,
 * each with its IMDb and the platform it streams on. A tap opens the ficha; a hold, the sheet.
 * The count lives in the header only (UX-09): «19», «19 de 31» while more can load, «3 de 19»
 * with «Mis plataformas» on.
 */
export const TmdbSearchResults = ({
  results,
  catalog,
  isSearching,
  hasSearched,
  error,
  rows,
  onRetry,
  kind = "ALL",
  loadedCount = results.length,
  total = loadedCount,
  canLoadMore = false,
  isLoadingMore = false,
  onLoadMore,
  hint,
  query = "",
  onSearchPeople,
  onDropYear,
  hasPlatforms = false,
  onOpenPerson,
  personAbove,
}: TmdbSearchResultsProps) => {
  const [onlyMine, setOnlyMine] = useState(false);
  const people = useSearchPeopleRow(query, kind === "ALL" && hasSearched && Boolean(onOpenPerson), personAbove);

  if (results.length > 0) {
    const mine = hasPlatforms && onlyMine;
    const shown = mine ? results.filter((result) => rows.factsFor?.(result)?.minePlatform != null) : results;
    // The winner is picked among everything found, so the toggle never crowns a different title.
    const winnerIndex = pickClearWinner(
      results.map((result) => ({ name: result.name, originalName: result.originalName ?? null })),
      query,
    );
    const winner = winnerIndex !== null && shown.includes(results[winnerIndex]) ? results[winnerIndex] : null;
    const wall = winner ? shown.filter((result) => result !== winner) : shown;
    const filtered = kind !== "ALL" && results.length !== loadedCount;
    const denominator = mine ? results.length : filtered ? loadedCount : canLoadMore ? Math.max(total, loadedCount) : null;
    const local = (result: (typeof results)[number]) =>
      catalog.get(tmdbCatalogKey(result.tmdbId, result.kind)) ?? catalog.get(String(result.tmdbId));
    const statusOf = (entry: ReturnType<typeof local>) => (entry?.watched ? "watched" : entry?.inWatchlist ? "watchlist" : null);

    return (
      <div className="space-y-7">
        <section className="space-y-3" aria-labelledby="buscar-resultados">
          {winner ? (
            <SearchBestResult
              key={tmdbCatalogKey(winner.tmdbId, winner.kind)}
              result={winner}
              titleId={local(winner)?.titleId ?? null}
              status={statusOf(local(winner))}
              rows={rows}
              query={query}
            />
          ) : null}
          <header className="flex min-h-11 items-center justify-between gap-3">
            <div className="flex min-w-0 items-baseline gap-2.5">
              <h2 id="buscar-resultados" className="text-[11px] font-medium uppercase tracking-[0.2em] text-mist">
                Títulos
              </h2>
              {/* Stays mounted while a new search runs so the digits roll to the new count. */}
              <p className="flex items-baseline gap-1.5 truncate text-xs text-paper/68" data-search-count>
                {isSearching ? <span className="buscar-shiny">Buscando…</span> : null}
                <WatchlistCountTicker count={shown.length} noun={false} />
                {denominator != null ? <span>de {denominator}</span> : null}
              </p>
            </div>
            {hasPlatforms ? (
              <button
                type="button"
                aria-pressed={onlyMine}
                onClick={() => setOnlyMine((on) => !on)}
                data-search-mine
                className={cn("cine-vidrio buscar-filtro press-scale shrink-0", focusRing)}
              >
                Mis plataformas
              </button>
            ) : null}
          </header>
          {wall.length > 0 ? (
            <ul className="grid grid-cols-3 gap-x-2.5 gap-y-5 sm:grid-cols-4 lg:grid-cols-6 lg:gap-x-3.5" data-search-wall>
              {wall.map((result, index) => {
                const key = tmdbCatalogKey(result.tmdbId, result.kind);
                const entry = local(result);
                const titleId = entry?.titleId ?? null;
                return (
                  <li key={key} className="buscar-entra min-w-0" style={dealStyle(index)}>
                    <SearchPosterTile
                      result={result}
                      titleId={titleId}
                      status={statusOf(entry)}
                      facts={rows.factsFor?.(result) ?? null}
                      href={rows.hrefFor(result, titleId)}
                      query={query}
                      onOpen={rows.onOpen}
                      onMenu={rows.onMenu}
                      log={rows.logFor?.(result) ?? null}
                      pinned={titleId !== null && titleId === rows.pinnedTitleId}
                      priority={index < 6}
                    />
                  </li>
                );
              })}
            </ul>
          ) : mine && !winner ? (
            <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-6 text-center" data-search-mine-empty>
              <p className="text-sm leading-relaxed text-paper/80">
                Ninguno de estos títulos está en tus plataformas{canLoadMore ? " por ahora" : ""}.
              </p>
              <button type="button" onClick={() => setOnlyMine(false)} className={cn("cine-vidrio buscar-filtro press-scale", focusRing)}>
                Ver todos
              </button>
            </div>
          ) : null}
          {canLoadMore && onLoadMore ? (
            <div className="flex justify-center pt-2" data-search-more>
              <button
                type="button"
                onClick={onLoadMore}
                disabled={isLoadingMore}
                className={cn("cine-vidrio buscar-filtro press-scale", focusRing)}
              >
                {isLoadingMore ? "Cargando…" : "Cargar 20 más"}
              </button>
            </div>
          ) : null}
        </section>
        {onOpenPerson && people.length > 0 ? <SearchPeopleRow people={people} query={query} onOpen={onOpenPerson} /> : null}
        {hint ? <footer>{hint}</footer> : null}
      </div>
    );
  }

  if (isSearching) {
    return <SearchResultsSkeleton />;
  }

  if (hasSearched && error) {
    return (
      <div className="space-y-3 rounded-2xl border border-danger-line bg-danger-well px-4 py-8 text-center sm:px-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-danger">
          Corte
        </p>
        <h2 className="font-serif text-2xl text-paper">No se pudo buscar</h2>
        <p className="mx-auto max-w-md text-sm leading-relaxed text-fog">{error}</p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {onRetry ? (
            <Button type="button" variant="secondary" onClick={onRetry}>
              Reintentar
            </Button>
          ) : null}
          <Button href="/watchlist" variant="ghost">
            Ir a Quiero ver
          </Button>
        </div>
      </div>
    );
  }

  if (hasSearched && !error) {
    const withoutYear = trailingYear(query);
    return (
      <EmptyState
        variant="buscar"
        title="Nada con esa búsqueda"
        description="Prueba otro título, o cambia entre Películas y Series."
        actions={
          onSearchPeople || (withoutYear && onDropYear) ? (
            <>
              {onSearchPeople ? (
                <button type="button" onClick={onSearchPeople} className={emptyChipClass}>
                  Buscar personas
                </button>
              ) : null}
              {withoutYear && onDropYear ? (
                <button type="button" onClick={() => onDropYear(withoutYear)} className={emptyChipClass}>
                  Quitar el año
                </button>
              ) : null}
            </>
          ) : undefined
        }
      />
    );
  }

  return null;
};
