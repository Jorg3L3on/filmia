"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { catalogBarChipClass } from "@/components/catalog-filters/filter-ui";
import { cn } from "@/lib/cn";
import { VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";
import { MOODS } from "@/lib/tonight/budget";
import { focusRing } from "@/lib/ui";

type TonightFiltersProps = {
  /** «Ánimo» (FIL-I31-2): one at a time; tapping the chosen one clears it. */
  moodId: string | null;
  onMood: (id: string | null) => void;
  /** Qué ver (FIL-I85-1): «Inicio» opens the row, where Extras' door used to be (it moved to Inicio). */
  home?: boolean;
  /** Phone only: the bedtime chip, last in the row so the moods scroll under nothing. */
  trailing?: ReactNode;
  className?: string;
};

const rowLabelClass = "w-14 shrink-0 text-[11px] font-medium uppercase tracking-[0.18em] text-fog";

/**
 * 44 px tall for the finger, pulled back by 4 px above and below so the row keeps the chips' 36 px
 * and the deck under it does not move.
 */
const homeLinkClass = cn(
  "btn-vidrio press-scale relative -my-1 inline-flex h-11 shrink-0 items-center gap-1 rounded-full pl-2.5 pr-4 text-sm font-semibold text-paper",
  focusRing,
);

/** The way back to Inicio from the deck (FIL-I85-1): before the moods, never in the dock. */
const HomeLink = () => (
  <Link href="/" className={homeLinkClass} data-que-ver="inicio">
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m15 6-6 6 6 6" />
    </svg>
    Inicio
  </Link>
);

/** Ver juntos' door (FIL-I68-6): a link to create the room; it touches neither the deck nor its engine. */
const VerJuntosLink = () => (
  <Link
    href={VER_JUNTOS_PATH}
    className={cn("rail-chip inline-flex shrink-0 items-center rounded-full border border-line px-3 text-sm font-medium text-paper", focusRing)}
    data-ver-juntos-entry="hoy"
  >
    Ver juntos
  </Link>
);

/** «Ánimo» over the deck (FIL-I31-2): one tap narrows Hoy. */
export const TonightFilters = ({ moodId, onMood, home = false, trailing = null, className }: TonightFiltersProps) => (
  <div className={cn("flex flex-col gap-1", className)}>
    {/* `avatar-room`: the rail ends before Perfil's avatar on a phone (FIL-I60-1). */}
    <div className="avatar-room flex items-center gap-2">
      {home ? (
        <>
          <HomeLink />
          <span aria-hidden="true" className="h-[22px] w-px shrink-0 bg-line" />
          <span id="tonight-mood-label" className="sr-only">
            Ánimo
          </span>
        </>
      ) : (
        <span id="tonight-mood-label" className={rowLabelClass}>
          Ánimo
        </span>
      )}
      <div
        role="group"
        aria-labelledby="tonight-mood-label"
        className={cn("rail rail-fade tonight-mood-rail flex min-w-0 flex-1 gap-1.5 overflow-x-auto", trailing ? "has-trailing" : null)}
      >
        {MOODS.map((mood) => (
          <button
            key={mood.id}
            type="button"
            aria-pressed={mood.id === moodId}
            onClick={() => onMood(mood.id === moodId ? null : mood.id)}
            className={cn(catalogBarChipClass(mood.id === moodId), "rail-chip")}
          >
            {mood.label}
          </button>
        ))}
        <VerJuntosLink />
      </div>
      {trailing ? <div className="flex shrink-0 sm:hidden">{trailing}</div> : null}
    </div>
  </div>
);
