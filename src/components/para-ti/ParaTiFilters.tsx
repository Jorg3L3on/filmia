"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { cn } from "@/lib/cn";
import type { AntojoId } from "@/lib/para-ti/antojos";
import {
  DEFAULT_FILTERS,
  ERAS,
  RUNTIMES,
  filtersToParams,
  type FilterCounts,
  type ParaTiFilters as Filters,
} from "@/lib/para-ti/rank";
import { focusRing } from "@/lib/ui";

/**
 * The antojo's controls (FIL-I61-1): a line that always says how many titles match, a sticky bar
 * with «Filtros» and the active filters as chips that wrap (nothing hides off screen), and a sheet
 * where every option shows how many titles it leaves. Each choice applies at once (the URL holds
 * the state, `router.replace` in a transition), so the counts are always the real ones.
 */

const KINDS = [
  { value: null, key: "all", label: "Películas y series" },
  { value: "MOVIE", key: "MOVIE", label: "Películas" },
  { value: "SERIES", key: "SERIES", label: "Series" },
] as const;

/** «Años 90», «2010s», «Clásicos». */
const eraName = (id: string) => {
  const era = ERAS.find((item) => item.id === id);
  if (!era) return "";
  if (era.id === "clasicos") return "Clásicos";
  return era.id === "1990s" ? "Años 90" : era.label;
};

const runtimeLabel = (minutes: number) => `Hasta ${minutes === 120 ? "2 h" : `${minutes} min`}`;

/** «38 películas · años 90 · en tus plataformas». */
export const countLine = (total: number, filters: Filters, noPlatforms: boolean) => {
  const noun =
    filters.kind === "MOVIE"
      ? total === 1 ? "película" : "películas"
      : filters.kind === "SERIES"
        ? total === 1 ? "serie" : "series"
        : total === 1 ? "título" : "títulos";
  const parts = [`${total} ${noun}`];
  if (filters.era) parts.push(filters.era === "1990s" ? "años 90" : eraName(filters.era).toLowerCase());
  if (filters.maxRuntime) parts.push(runtimeLabel(filters.maxRuntime).toLowerCase());
  if (filters.onlyMine && !noPlatforms) parts.push("en tus plataformas");
  return parts.join(" · ");
};

type Chip = { key: string; label: string; without: Filters };

const activeChips = (filters: Filters, noPlatforms: boolean): Chip[] => {
  const chips: Chip[] = [];
  if (filters.kind) {
    chips.push({ key: "kind", label: filters.kind === "MOVIE" ? "Películas" : "Series", without: { ...filters, kind: null } });
  }
  if (filters.era) {
    chips.push({ key: "era", label: eraName(filters.era), without: { ...filters, era: null } });
  }
  if (filters.maxRuntime) {
    chips.push({ key: "runtime", label: runtimeLabel(filters.maxRuntime), without: { ...filters, maxRuntime: null } });
  }
  if (filters.onlyMine && !noPlatforms) {
    chips.push({ key: "mine", label: "Tus plataformas", without: { ...filters, onlyMine: false } });
  }
  return chips;
};

export type ParaTiView = "grid" | "shelf";

export const ParaTiFilters = ({
  antojo,
  filters,
  counts,
  noPlatforms,
  view,
}: {
  antojo: AntojoId;
  filters: Filters;
  counts: FilterCounts;
  noPlatforms: boolean;
  view: ParaTiView;
}) => {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const go = (next: Filters, nextView: ParaTiView = view) => {
    const query = new URLSearchParams({ antojo, ...filtersToParams(next), ...(nextView === "shelf" ? { vista: "estante" } : {}) });
    startTransition(() => router.replace(`/para-ti?${query}`, { scroll: false }));
  };
  const chips = activeChips(filters, noPlatforms);
  const changed = JSON.stringify(filtersToParams(filters)) !== JSON.stringify(filtersToParams(DEFAULT_FILTERS));

  return (
    <>
      <p className="para-ti-count" aria-live="polite" data-pending={pending || undefined}>
        {countLine(counts.total, filters, noPlatforms)}
      </p>
      <div className="para-ti-bar" data-pending={pending || undefined}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn("para-ti-filter-button", focusRing)}
          aria-haspopup="dialog"
        >
          <FilterIcon />
          Filtros
          {chips.length > 0 ? <span className="para-ti-filter-badge">{chips.length}</span> : null}
        </button>
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => go(chip.without)}
            className={cn("para-ti-chip", focusRing)}
            aria-label={`Quitar ${chip.label}`}
          >
            {chip.label}
            <span aria-hidden="true" className="para-ti-chip-x">
              ×
            </span>
          </button>
        ))}
        <div className="para-ti-view" role="radiogroup" aria-label="Vista">
          <button
            type="button"
            role="radio"
            aria-checked={view === "grid"}
            onClick={() => go(filters, "grid")}
            aria-label="Cuadrícula"
            title="Cuadrícula"
            className={cn("para-ti-view-item", focusRing)}
          >
            <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className="size-4">
              <rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1" />
              <rect x="9" y="1.5" width="5.5" height="5.5" rx="1" />
              <rect x="1.5" y="9" width="5.5" height="5.5" rx="1" />
              <rect x="9" y="9" width="5.5" height="5.5" rx="1" />
            </svg>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={view === "shelf"}
            onClick={() => go(filters, "shelf")}
            aria-label="Estante"
            title="Estante"
            className={cn("para-ti-view-item", focusRing)}
          >
            <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className="size-4">
              <rect x="1" y="3" width="2.5" height="10" rx="0.6" />
              <rect x="4.5" y="3" width="2.5" height="10" rx="0.6" />
              <rect x="8" y="1.5" width="7" height="13" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} labelledBy={titleId} align="bottom" panelClassName="para-ti-sheet sm:mb-8">
        <div className="flex min-h-0 flex-1 flex-col px-5 pt-3">
          <SheetHandle className="self-center" />
          <h2 id={titleId} className="font-serif text-2xl text-paper">
            Filtros
          </h2>
          <div className="para-ti-sheet-body" data-no-sheet-drag data-pending={pending || undefined}>
            <Facet label="Tipo">
              {KINDS.map((kind) => (
                <Option
                  key={kind.key}
                  label={kind.label}
                  count={counts.kind[kind.key]}
                  selected={filters.kind === kind.value}
                  onSelect={() => go({ ...filters, kind: kind.value })}
                />
              ))}
            </Facet>
            <Facet label="Época">
              <Option label="Cualquiera" count={counts.era.all} selected={!filters.era} onSelect={() => go({ ...filters, era: null })} />
              {ERAS.map((era) => (
                <Option
                  key={era.id}
                  label={eraName(era.id)}
                  count={counts.era[era.id]}
                  selected={filters.era === era.id}
                  onSelect={() => go({ ...filters, era: era.id })}
                />
              ))}
            </Facet>
            <Facet label="Duración">
              <Option
                label="Cualquiera"
                count={counts.runtime.all}
                selected={!filters.maxRuntime}
                onSelect={() => go({ ...filters, maxRuntime: null })}
              />
              {RUNTIMES.map((minutes) => (
                <Option
                  key={minutes}
                  label={runtimeLabel(minutes)}
                  count={counts.runtime[minutes]}
                  selected={filters.maxRuntime === minutes}
                  onSelect={() => go({ ...filters, maxRuntime: minutes })}
                />
              ))}
            </Facet>
            <Facet label="Dónde">
              {noPlatforms ? (
                <p className="text-sm text-fog">
                  Ves todo lo que hay en México.{" "}
                  <Link href="/perfil" className={cn("text-paper underline underline-offset-4", focusRing)}>
                    Elige tus plataformas
                  </Link>{" "}
                  para ver solo lo tuyo.
                </p>
              ) : (
                <>
                  <Option
                    label="Solo mis plataformas"
                    count={counts.onlyMine.on}
                    selected={filters.onlyMine}
                    onSelect={() => go({ ...filters, onlyMine: true })}
                  />
                  <Option
                    label="Todas las plataformas"
                    count={counts.onlyMine.off}
                    selected={!filters.onlyMine}
                    onSelect={() => go({ ...filters, onlyMine: false })}
                  />
                </>
              )}
            </Facet>
          </div>
          <div className="para-ti-sheet-foot">
            <button
              type="button"
              disabled={!changed}
              onClick={() => go(DEFAULT_FILTERS)}
              className={cn("para-ti-cta is-ghost", focusRing)}
            >
              Limpiar
            </button>
            <button type="button" onClick={() => setOpen(false)} className={cn("para-ti-cta flex-1 justify-center", focusRing)}>
              {pending ? "Contando…" : `Ver ${counts.total} ${counts.total === 1 ? "título" : "títulos"}`}
            </button>
          </div>
        </div>
      </Sheet>
    </>
  );
};

const Facet = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <fieldset className="para-ti-facet">
    <legend className="para-ti-facet-label">{label}</legend>
    <div className="para-ti-facet-options">{children}</div>
  </fieldset>
);

const Option = ({
  label,
  count,
  selected,
  onSelect,
}: {
  label: string;
  count: number;
  selected: boolean;
  onSelect: () => void;
}) => (
  <button
    type="button"
    role="radio"
    aria-checked={selected}
    aria-label={`${label}, ${count} ${count === 1 ? "título" : "títulos"}`}
    data-empty={count === 0 && !selected ? "" : undefined}
    onClick={onSelect}
    className={cn("para-ti-option", focusRing)}
  >
    <span>{label}</span>
    <span className="para-ti-option-count">{count}</span>
  </button>
);

const FilterIcon = () => (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <path d="M2 4h12M4.5 8h7M7 12h2" />
  </svg>
);
