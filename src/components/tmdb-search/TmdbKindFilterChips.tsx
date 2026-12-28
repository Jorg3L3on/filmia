"use client";

import { useEffect, useRef } from "react";
import { KIND_CHIPS } from "@/lib/catalog-filters";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** Buscar's chips: the shared kind chips plus «Persona» (only here, not in Quiero ver): anyone who makes films, by name (FIL-131). */
export const BUSCAR_CHIPS = [
  ...KIND_CHIPS,
  { value: "PERSON" as const, label: "Persona" },
] as const;

export type BuscarChipValue = (typeof BUSCAR_CHIPS)[number]["value"];

type TmdbKindFilterChipsProps = {
  value: BuscarChipValue;
  onChange: (value: BuscarChipValue) => void;
};

/**
 * Buscar's filters as clear glass chips (FIL-I98): 44 px for thumbs, the chosen one white glass
 * with dark text. No colour: the posters below are the colour of this page.
 */
export const TmdbKindFilterChips = ({ value, onChange }: TmdbKindFilterChipsProps) => {
  const railRef = useRef<HTMLDivElement>(null);
  // Large text or a narrow phone: the rail scrolls, and the chosen chip comes into view.
  useEffect(() => {
    const rail = railRef.current;
    const chosen = rail?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (rail && chosen) {
      rail.scrollLeft = Math.max(0, chosen.offsetLeft - (rail.clientWidth - chosen.offsetWidth) / 2);
    }
  }, [value]);
  return (
  <div
    ref={railRef}
    role="group"
    aria-label="Buscar por"
    // The rail scrolls (overflow clips both axes): padding gives the glass its shadow, negative margins keep the layout.
    className="rail relative -mx-4 -my-2 flex gap-1.5 overflow-x-auto px-4 py-2 sm:mx-0 sm:px-0"
  >
    {BUSCAR_CHIPS.map((chip) => (
      <button
        key={chip.value}
        type="button"
        aria-pressed={value === chip.value}
        onClick={() => onChange(chip.value)}
        className={cn("cine-vidrio buscar-filtro is-tipo press-scale shrink-0", focusRing)}
      >
        {chip.label}
      </button>
    ))}
  </div>
  );
};
