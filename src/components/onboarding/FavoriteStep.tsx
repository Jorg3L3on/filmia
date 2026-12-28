"use client";

import { useState, type RefObject } from "react";
import { PosterImage } from "@/components/PosterImage";
import { OnboardingSearchField } from "@/components/onboarding/OnboardingSearchField";
import { CheckIcon, PosterPickTile } from "@/components/onboarding/PosterPickTile";
import { StepHeader } from "@/components/onboarding/StepHeader";
import { useOnboardingSearch } from "@/components/onboarding/useOnboardingSearch";
import type { FlowTitle } from "@/components/onboarding/types";
import { TITLE_KIND_LABEL } from "@/lib/labels";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import { buttonClass } from "@/lib/ui";

type FavoriteStepProps = {
  favorite: FlowTitle | null;
  isSaving: boolean;
  onPick: (title: FlowTitle) => void;
  tmdbConfigured: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
};

export const FavoriteStep = ({ favorite, isSaving, onPick, tmdbConfigured, headingRef }: FavoriteStepProps) => {
  // «Tu película favorita»: films only, no series in the results (UX-07).
  const search = useOnboardingSearch({ enabled: tmdbConfigured, kind: "MOVIE" });
  const [changing, setChanging] = useState(false);

  const choose = (result: TmdbCatalogResult) => {
    onPick({
      tmdbId: result.tmdbId,
      kind: result.kind,
      name: result.name,
      originalName: result.originalName,
      year: result.year,
      posterPath: result.posterPath,
      titleId: null,
      createdByFlow: true,
    });
    setChanging(false);
    search.clear();
  };

  const showSearch = !favorite || changing;

  return (
    <div className="space-y-6">
      <StepHeader
        headingRef={headingRef}
        eyebrow="De todos los tiempos"
        title="Tu película favorita"
        lede="La que recomiendas sin pensarlo. Inicio la usará como brújula: «porque le diste 5★ a…»."
      />

      {favorite ? (
        <section
          key={`${favorite.kind}:${favorite.tmdbId}`}
          aria-label="Tu favorita"
          className="favorite-hero relative mx-auto flex w-full max-w-sm items-end gap-4 vidrio-panel p-4"
        >
          <div className="relative w-28 shrink-0 overflow-hidden rounded-poster shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
            <PosterImage name={favorite.name} posterPath={favorite.posterPath} priority sizes="112px" />
            <span className="year-check" aria-hidden="true">
              <CheckIcon />
            </span>
          </div>
          <div className="min-w-0 flex-1 space-y-1.5 pb-1">
            <p className="text-sm text-fog">Tu favorita</p>
            <h2 className="font-serif text-xl leading-tight text-paper">{favorite.name}</h2>
            <p className="text-sm text-fog">
              {[favorite.year, TITLE_KIND_LABEL[favorite.kind]].filter(Boolean).join(" · ")}
            </p>
            <p className="favorite-stars text-star" aria-label="Cinco estrellas">
              {"★★★★★".split("").map((star, index) => (
                <span key={index} style={{ animationDelay: `${120 + index * 70}ms` }}>
                  {star}
                </span>
              ))}
            </p>
            <p className="text-sm text-fog" aria-live="polite">
              {isSaving ? "Guardando…" : "Guardada en Favoritas."}
            </p>
            <button
              type="button"
              onClick={() => setChanging((value) => !value)}
              className={buttonClass({ variant: "secondary", className: "press-scale mt-1" })}
            >
              {changing ? "Dejarla así" : "Cambiarla"}
            </button>
          </div>
        </section>
      ) : null}

      {showSearch ? (
        <div className="space-y-4">
          {tmdbConfigured ? (
            <OnboardingSearchField
              value={search.query}
              onChange={search.onQueryChange}
              onSubmit={search.submit}
              label="Buscar tu película favorita"
              placeholder="Interestelar, Amélie, El Padrino…"
              autoFocus={!favorite}
            />
          ) : (
            <p className="vidrio-panel px-4 py-3 text-sm text-fog">
              La búsqueda no está disponible ahora. Puedes saltar este paso y añadirla después desde Buscar.
            </p>
          )}

          {search.error ? (
            <p role="alert" className="vidrio-aviso">
              {search.error}
            </p>
          ) : null}

          {search.results.length > 0 ? (
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4" aria-label="Resultados">
              {search.results.slice(0, 12).map((result, index) => {
                const key = `${result.kind}:${result.tmdbId}`;
                return (
                  <PosterPickTile
                    key={key}
                    index={index}
                    name={result.name}
                    posterPath={result.posterPath}
                    year={result.year}
                    caption={[result.year, result.kind === "SERIES" ? "Serie" : null].filter(Boolean).join(" · ") || null}
                    state="none"
                    disabled={search.isSearching}
                    onClick={() => choose(result)}
                    ariaLabel={`Elegir ${result.name}${result.year ? ` (${result.year})` : ""} como tu favorita`}
                  />
                );
              })}
            </ul>
          ) : search.hasSearched && !search.isSearching && !search.error ? (
            <p className="text-sm text-fog">Nada con ese nombre. Prueba con el título original.</p>
          ) : search.isSearching ? (
            <p className="text-sm text-fog" aria-live="polite">
              Buscando…
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
