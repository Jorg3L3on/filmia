"use client";

import { useEffect, useEffectEvent, useState, type RefObject } from "react";
import { getOnboardingSuggestions } from "@/app/actions/onboarding";
import { ShimmerBlock } from "@/components/PageSkeletons";
import { PlatformLogo } from "@/components/PlatformLogo";
import { OnboardingSearchField } from "@/components/onboarding/OnboardingSearchField";
import { PosterPickTile } from "@/components/onboarding/PosterPickTile";
import { StepHeader } from "@/components/onboarding/StepHeader";
import { flowTitleKey, type FlowTitle } from "@/components/onboarding/types";
import { useOnboardingSearch } from "@/components/onboarding/useOnboardingSearch";
import type { Platform } from "@/db/enums";
import { answerOr } from "@/lib/action-answer";
import type { SuggestionItem } from "@/lib/onboarding/load";
import { MIN_ONBOARDING_TITLES, quickPickRemaining } from "@/lib/onboarding/steps";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { buttonClass } from "@/lib/ui";

type WatchlistStepProps = {
  /**
   * «quiero-ver» is the regular step; «tres» is the detour before Inicio (FIL-I11): same one-tap
   * grid, but it counts every title in the account toward three and always has suggestions.
   */
  variant?: "quiero-ver" | "tres";
  /** «Elige 3» reached by «Saltar a lo mínimo» or an early «Entrar» (UX-02). */
  detoured?: boolean;
  /** Titles in the account (seen, rated, favorite or queued), for the «tres» counter. */
  accountTitleCount?: number;
  platforms: Platform[];
  /** Everything already in the library (watched or queued): never suggest it again. */
  libraryTmdbIds: number[];
  queue: FlowTitle[];
  /** Titles whose last tap is still being saved (`flowTitleKey`). */
  saving: ReadonlySet<string>;
  onToggle: (title: FlowTitle) => void;
  suggestions: SuggestionItem[] | null;
  onSuggestions: (items: SuggestionItem[]) => void;
  tmdbConfigured: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
};

type Candidate = {
  tmdbId: number;
  kind: "MOVIE" | "SERIES";
  name: string;
  originalName: string | null;
  year: number | null;
  posterPath: string | null;
  platform?: Platform | null;
};

export const WatchlistStep = ({
  variant = "quiero-ver",
  detoured = false,
  accountTitleCount = 0,
  platforms,
  libraryTmdbIds,
  queue,
  saving,
  onToggle,
  suggestions,
  onSuggestions,
  tmdbConfigured,
  headingRef,
}: WatchlistStepProps) => {
  const search = useOnboardingSearch({ enabled: tmdbConfigured });
  const [loadFailed, setLoadFailed] = useState(false);
  const isQuickPick = variant === "tres";
  const showSuggestions = platforms.length > 0 || isQuickPick;
  const excludeKey = [...new Set([...libraryTmdbIds, ...queue.map((title) => title.tmdbId)])].join(",");

  const askSuggestions = () => {
    const exclude = excludeKey ? excludeKey.split(",").map(Number) : [];
    return answerOr<SuggestionItem[] | null>(
      () => getOnboardingSuggestions(exclude, { popularFallback: isQuickPick }),
      () => null,
    );
  };
  const settleSuggestions = (items: SuggestionItem[] | null) => {
    // Not saved as an empty list: that would say there is nothing to suggest, for good.
    if (items) {
      onSuggestions(items);
    } else {
      setLoadFailed(true);
    }
  };
  const askOnArrival = useEffectEvent(askSuggestions);
  const settleOnArrival = useEffectEvent(settleSuggestions);

  // Once per visit; the queue only seeds the exclusion.
  useEffect(() => {
    if (suggestions || !tmdbConfigured || !showSuggestions) {
      return;
    }
    let gone = false;
    void askOnArrival().then((items) => {
      if (!gone) {
        settleOnArrival(items);
      }
    });
    return () => {
      gone = true;
    };
  }, [suggestions, tmdbConfigured, showSuggestions]);

  const queued = new Set(queue.map(flowTitleKey));

  const toggle = (candidate: Candidate) =>
    onToggle({
      tmdbId: candidate.tmdbId,
      kind: candidate.kind,
      name: candidate.name,
      originalName: candidate.originalName,
      year: candidate.year,
      posterPath: candidate.posterPath,
      titleId: null,
      createdByFlow: true,
      platform: candidate.platform ?? null,
    });

  const tileState = (candidate: Candidate) => (queued.has(flowTitleKey(candidate)) ? "selected" : "none") as "selected" | "none";

  const label = (candidate: Candidate) =>
    queued.has(flowTitleKey(candidate))
      ? `Quitar ${candidate.name} de Quiero ver`
      : `Añadir ${candidate.name}${candidate.year ? ` (${candidate.year})` : ""} a Quiero ver`;

  const remaining = quickPickRemaining(accountTitleCount);
  const isLoading = !suggestions && !loadFailed && tmdbConfigured;
  const suggestionsHeading =
    platforms.length > 0
      ? isLoading
        ? "Buscando en tus plataformas…"
        : "Populares en tus plataformas"
      : isLoading
        ? "Buscando lo más visto…"
        : "Lo más visto ahora";

  return (
    <div className="space-y-6">
      {isQuickPick ? (
        <StepHeader
          headingRef={headingRef}
          eyebrow={detoured ? "Solo falta esto para entrar" : "Antes de entrar"}
          title="Elige 3 para empezar"
          lede="Inicio elige tu noche entre lo que guardas. Toca tres que quieras ver y ya tiene de dónde escoger."
        />
      ) : (
        <StepHeader
          headingRef={headingRef}
          eyebrow="Quiero ver"
          title="¿Qué quieres ver?"
          lede={
            platforms.length > 0
              ? "Lo que está incluido en tus plataformas ahora mismo. Toca para guardar en Quiero ver."
              : "Busca lo que tienes pendiente y guárdalo en Quiero ver."
          }
        />
      )}

      {isQuickPick ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <p className="queue-counter text-sm font-semibold text-paper" aria-live="polite" aria-atomic="true">
              <span key={Math.min(accountTitleCount, MIN_ONBOARDING_TITLES)} className="queue-counter-num inline-block">
                {Math.min(accountTitleCount, MIN_ONBOARDING_TITLES)}
              </span>{" "}
              de {MIN_ONBOARDING_TITLES}
            </p>
            <p className="text-sm text-fog">
              {remaining > 0 ? `Te ${remaining === 1 ? "falta 1" : `faltan ${remaining}`}` : "Listo, ya puedes entrar."}
            </p>
          </div>
          <div className="quick-pick-meter" aria-hidden="true">
            {Array.from({ length: MIN_ONBOARDING_TITLES }, (_, index) => (
              <span key={index} className={index < accountTitleCount ? "is-filled" : undefined} />
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-0.5">
          <p className="queue-counter text-sm font-semibold text-paper" aria-live="polite" aria-atomic="true">
            <span key={queue.length} className="queue-counter-num inline-block">
              {queue.length}
            </span>{" "}
            en Quiero ver
          </p>
          <p className="text-sm text-fog">Con 3 o más, Inicio tiene de dónde elegir.</p>
        </div>
      )}

      {tmdbConfigured ? (
        <OnboardingSearchField
          value={search.query}
          onChange={search.onQueryChange}
          onSubmit={search.submit}
          label="Buscar títulos para Quiero ver"
          placeholder="Busca una peli o serie…"
        />
      ) : null}

      {search.results.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-fog">Resultados</h2>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {search.results.slice(0, 8).map((result, index) => (
              <PosterPickTile
                key={`${result.kind}:${result.tmdbId}`}
                index={index}
                name={result.name}
                posterPath={result.posterPath}
                year={result.year}
                caption={[result.year, result.kind === "SERIES" ? "Serie" : null].filter(Boolean).join(" · ") || null}
                state={tileState(result)}
                saving={saving.has(flowTitleKey(result))}
                disabled={search.isSearching}
                onClick={() => toggle(result)}
                ariaLabel={label(result)}
              />
            ))}
          </ul>
        </section>
      ) : search.error ? (
        <p role="alert" className="vidrio-aviso">
          {search.error}
        </p>
      ) : search.isSearching ? (
        <p className="text-sm text-fog" aria-live="polite">
          Buscando…
        </p>
      ) : search.hasSearched ? (
        <p className="text-sm text-fog">Nada con ese nombre.</p>
      ) : null}

      {showSuggestions ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-fog">{suggestionsHeading}</h2>
          {!suggestions && loadFailed ? (
            <div className="vidrio-panel flex flex-col items-start gap-3 p-4">
              <p role="alert" className="text-sm text-paper">
                No pudimos traer sugerencias. Revisa tu señal.
              </p>
              <button
                type="button"
                className={buttonClass({ variant: "secondary", className: "press-scale" })}
                onClick={() => {
                  setLoadFailed(false);
                  void askSuggestions().then(settleSuggestions);
                }}
              >
                Reintentar
              </button>
            </div>
          ) : isLoading ? (
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4" aria-hidden="true">
              {Array.from({ length: 6 }, (_, index) => (
                <li key={index}>
                  <ShimmerBlock className="aspect-[2/3] w-full rounded-poster" />
                </li>
              ))}
            </ul>
          ) : suggestions && suggestions.length > 0 ? (
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4" aria-label={suggestionsHeading}>
              {suggestions.map((item, index) => (
                <PosterPickTile
                  key={`${item.kind}:${item.tmdbId}`}
                  index={index}
                  priority={index < 3}
                  name={item.name}
                  posterPath={item.posterPath}
                  year={item.year}
                  caption={[item.year, item.kind === "SERIES" ? "Serie" : null].filter(Boolean).join(" · ") || null}
                  state={tileState(item)}
                  saving={saving.has(flowTitleKey(item))}
                  badge={
                    item.platform ? (
                      <span title={PLATFORM_SERVICE_LABEL[item.platform]}>
                        <PlatformLogo platform={item.platform} size={22} className="rounded-md shadow" />
                      </span>
                    ) : null
                  }
                  onClick={() => toggle(item)}
                  ariaLabel={label(item)}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fog">No encontramos sugerencias ahora. Usa el buscador.</p>
          )}
        </section>
      ) : null}
    </div>
  );
};
