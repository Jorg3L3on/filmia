"use client";

import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";
import { useJuntosView } from "./JuntosView";
import { JUNTOS_FILTERS } from "./view";

/** Todas / De la lista / Nuevas. */
export const FilterTabs = () => {
  const { state, filterBy } = useJuntosView();
  return (
    <div role="group" aria-label="Filtrar propuestas" className="flex flex-wrap gap-2">
      {JUNTOS_FILTERS.map(({ value, label }) => {
        const on = state.filter === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={on}
            onClick={() => {
              if (!on) filterBy(value);
            }}
            className={cn("vidrio press-scale min-h-11 px-4 text-sm font-semibold", on && "vidrio-elegido", focusRing)}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
};
