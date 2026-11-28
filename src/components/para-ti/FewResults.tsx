import Link from "next/link";
import type { AntojoId } from "@/lib/para-ti/antojos";
import { eraName, runtimeLabel } from "@/lib/para-ti/filter-labels";
import { filtersToParams, type ParaTiFilters, type Relaxation } from "@/lib/para-ti/rank";
import { focusRing } from "@/lib/ui";

const fixLabel = (option: Relaxation, filters: ParaTiFilters) => {
  switch (option.key) {
    case "mine":
      return "Todas las plataformas";
    case "era":
      return `Quitar ${filters.era ? eraName(filters.era).toLowerCase().replace(/^años/, "años") : "época"}`;
    case "runtime":
      return `Quitar «${filters.maxRuntime ? runtimeLabel(filters.maxRuntime).toLowerCase() : "duración"}»`;
    case "kind":
      return "Películas y series";
  }
};

/**
 * «Pocos resultados» (FIL-I61-3): when a search is thin, say so and offer each filter that could
 * go, with how many titles it adds. Zero results use the same card, so it is never a dead end.
 */
export const FewResults = ({
  antojo,
  label,
  total,
  filters,
  options,
  view,
}: {
  antojo: AntojoId;
  label: string;
  total: number;
  filters: ParaTiFilters;
  options: Relaxation[];
  view: "grid" | "shelf";
}) => {
  const href = (next: ParaTiFilters) =>
    `/para-ti?${new URLSearchParams({ antojo, ...filtersToParams(next), ...(view === "shelf" ? { vista: "estante" } : {}) })}`;
  return (
    <section className="para-ti-few" role="status" aria-label="Pocos resultados">
      <p className="font-serif text-xl text-paper">
        {total === 0 ? `Nada de «${label}» con estos filtros` : `Solo ${total === 1 ? "uno" : total} con estos filtros`}
      </p>
      <p className="mt-1 text-sm text-fog">
        {options.length > 0 ? "Abre un poco la búsqueda:" : "Prueba otro antojo; mañana habrá más títulos aquí."}
      </p>
      {options.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {options.map((option) => (
            <Link key={option.key} href={href(option.filters)} replace scroll={false} className={`para-ti-fix ${focusRing}`}>
              {fixLabel(option, filters)}
              <span className="para-ti-fix-gain">+{option.gain}</span>
            </Link>
          ))}
        </div>
      ) : null}
    </section>
  );
};
