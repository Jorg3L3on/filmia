"use client";

import { Suspense, use, useEffect, useState, type RefObject } from "react";
import { ImdbBadge } from "@/components/ImdbBadge";
import { ShimmerBlock } from "@/components/PageSkeletons";
import { OnboardingSearchField } from "@/components/onboarding/OnboardingSearchField";
import { CheckIcon, PosterPickTile, StarIcon } from "@/components/onboarding/PosterPickTile";
import { StepHeader } from "@/components/onboarding/StepHeader";
import { useOnboardingSearch } from "@/components/onboarding/useOnboardingSearch";
import type { YearGrid, YearGridItem } from "@/lib/onboarding/load";
import {
  YEAR_PICK_LABEL,
  YEAR_PICK_NEXT_ACTION,
  yearPickStateOf,
  type YearGridSelection,
  type YearPickState,
} from "@/lib/onboarding/year-grid";

type YearStepProps = {
  yearGridPromise: Promise<YearGrid>;
  extraItems: YearGridItem[];
  onExtraItem: (item: YearGridItem) => void;
  selection: YearGridSelection | null;
  /** The grid is here: mark what the account already holds of it. */
  onStart: (tmdbIds: number[]) => void;
  onKnow: (items: readonly YearGridItem[]) => void;
  /** Next state of the title, already on its way to being saved. */
  onTap: (item: YearGridItem) => YearPickState;
  tmdbConfigured: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
};

export const YearStep = (props: YearStepProps) => (
  <Suspense fallback={<YearStepSkeleton headingRef={props.headingRef} />}>
    <YearStepBody {...props} />
  </Suspense>
);

const YearStepBody = ({
  yearGridPromise,
  extraItems,
  onExtraItem,
  selection,
  onStart,
  onKnow,
  onTap,
  tmdbConfigured,
  headingRef,
}: YearStepProps) => {
  const grid = use(yearGridPromise);
  const items = [...grid.items, ...extraItems.filter((extra) => !grid.items.some((item) => item.tmdbId === extra.tmdbId))];
  const search = useOnboardingSearch({ enabled: tmdbConfigured, year: grid.year, kind: "MOVIE" });
  const [announcement, setAnnouncement] = useState("");

  // Resume: what the library already says about these titles (watched / 5★).
  useEffect(() => {
    onKnow(grid.items);
    onStart(items.map((item) => item.tmdbId));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once when the grid resolves
  }, [grid.year]);

  const current = selection ?? { seen: new Set<number>(), favoriteTmdbId: null };

  const tap = (item: YearGridItem) => {
    setAnnouncement(`${item.name}: ${YEAR_PICK_LABEL[onTap(item)]}.`);
  };

  const addFromSearch = (result: { tmdbId: number; kind: "MOVIE" | "SERIES"; name: string; originalName: string | null; year: number | null; posterPath: string | null }) => {
    const item: YearGridItem = {
      tmdbId: result.tmdbId,
      kind: result.kind,
      name: result.name,
      originalName: result.originalName,
      year: result.year,
      posterPath: result.posterPath,
      imdbRating: null,
      voteAverage: null,
      voteCount: 0,
    };
    onExtraItem(item);
    search.clear();
    if (yearPickStateOf(current, item.tmdbId) === "none") {
      tap(item);
    }
  };

  const seenCount = current.seen.size;

  return (
    <div className="space-y-6">
      <StepHeader
        headingRef={headingRef}
        eyebrow={`Este año · ${grid.year}`}
        title={`Lo mejor de ${grid.year}`}
        lede="Toca las que ya viste. Vuelve a tocar una para hacerla tu favorita del año."
      />

      <div className="flex items-center justify-between gap-3 text-sm">
        <p className="text-fog" aria-live="polite">
          {seenCount === 0
            ? "Nada marcado todavía."
            : `${seenCount} ${seenCount === 1 ? "vista" : "vistas"}${current.favoriteTmdbId != null ? " · 1 favorita" : ""}`}
        </p>
        <Legend />
      </div>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      {items.length > 0 ? (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4" aria-label={`Películas populares de ${grid.year}`}>
          {items.map((item, index) => {
            const state = yearPickStateOf(current, item.tmdbId);
            return (
              <PosterPickTile
                key={item.tmdbId}
                index={index}
                name={item.name}
                posterPath={item.posterPath}
                year={item.year}
                priority={index < 3}
                state={state}
                badge={
                  item.imdbRating != null ? (
                    <ImdbBadge rating={item.imdbRating} compact />
                  ) : item.voteAverage != null ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-star" title={`TMDB ${item.voteAverage.toFixed(1)}/10`}>
                      <span aria-hidden="true">★</span>
                      {item.voteAverage.toFixed(1)}
                    </span>
                  ) : null
                }
                onClick={() => tap(item)}
                ariaLabel={`${item.name}: ${YEAR_PICK_LABEL[state]}. Toca para ${YEAR_PICK_NEXT_ACTION[state]}.`}
              />
            );
          })}
        </ul>
      ) : (
        <p className="vidrio-panel px-4 py-3 text-sm text-fog">
          No pudimos cargar los estrenos. Busca una abajo o salta este paso.
        </p>
      )}

      {tmdbConfigured ? (
        <div className="space-y-3">
          <OnboardingSearchField
            value={search.query}
            onChange={search.onQueryChange}
            onSubmit={search.submit}
            label={`Buscar otra película de ${grid.year}`}
            placeholder={`¿Otra de ${grid.year}? Búscala…`}
          />
          {search.results.length > 0 ? (
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4" aria-label="Resultados">
              {search.results.slice(0, 8).map((result, index) => (
                <PosterPickTile
                  key={`${result.kind}:${result.tmdbId}`}
                  index={index}
                  name={result.name}
                  posterPath={result.posterPath}
                  year={result.year}
                  state={yearPickStateOf(current, result.tmdbId)}
                  disabled={search.isSearching}
                  onClick={() => addFromSearch(result)}
                  ariaLabel={`Añadir ${result.name} como vista`}
                />
              ))}
            </ul>
          ) : search.error ? (
            <p role="alert" className="vidrio-aviso">
              {search.error}
            </p>
          ) : search.isSearching ? (
            <p className="text-sm text-fog" aria-live="polite">
              Buscando…
            </p>
          ) : search.hasSearched ? (
            <p className="text-sm text-fog">Nada de {grid.year} con ese nombre.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

const Legend = () => (
  <ul className="flex items-center gap-3 text-sm text-fog" aria-hidden="true">
    <li className="flex items-center gap-1.5">
      <span className="year-check is-leyenda">
        <CheckIcon />
      </span>
      1 toque
    </li>
    <li className="flex items-center gap-1.5">
      <span className="year-crown is-leyenda">
        <StarIcon />
      </span>
      2 toques
    </li>
  </ul>
);

const YearStepSkeleton = ({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) => (
  <div className="space-y-6" aria-busy="true">
    <StepHeader headingRef={headingRef} eyebrow="Este año" title="Lo mejor del año" lede="Buscando los estrenos más vistos…" />
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
      {Array.from({ length: 9 }, (_, index) => (
        <li key={index}>
          <ShimmerBlock className="aspect-[2/3] w-full rounded-poster" />
        </li>
      ))}
    </ul>
  </div>
);
