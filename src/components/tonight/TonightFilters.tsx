"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { catalogBarChipClass } from "@/components/catalog-filters/filter-ui";
import { JuegosIcon } from "@/components/juegos/JuegosIcon";
import { cn } from "@/lib/cn";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import { VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";
import { MOODS } from "@/lib/tonight/budget";
import { focusRing } from "@/lib/ui";

type TonightFiltersProps = {
  /** «Ánimo» (FIL-I31-2): one at a time; tapping the chosen one clears it. */
  moodId: string | null;
  onMood: (id: string | null) => void;
  /** Extras' door (FIL-I50-2, entry A): takes the label's place; `fresh` lights the «nuevo» dot. */
  juegos?: { fresh: boolean } | null;
  /** Phone only: the bedtime chip, last in the row so the moods scroll under nothing. */
  trailing?: ReactNode;
  className?: string;
};

const rowLabelClass = "w-14 shrink-0 text-[11px] font-medium uppercase tracking-[0.18em] text-fog";

/**
 * 44 px tall for the finger, pulled back by 4 px above and below so the row keeps the chips' 36 px
 * and the deck under it does not move.
 */
const juegosButtonClass = cn(
  "press-scale relative -my-1 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent pl-3 pr-3.5 text-sm font-semibold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,.38),0_12px_24px_-12px_rgba(255,122,69,.85)] transition-colors hover:bg-accent-hover",
  focusRing,
);

/** Extras' door on Hoy: before the moods, never in the dock (FIL-I50-2). */
const JuegosButton = ({ fresh }: { fresh: boolean }) => (
  <Link href={`${JUEGOS_PATH}?desde=boton`} className={juegosButtonClass} data-juegos-entry="boton">
    <JuegosIcon className="size-[1.15rem]" />
    Extras
    {fresh ? (
      <>
        <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-[2.5px] border-canvas bg-star" />
        <span className="sr-only">, hay algo nuevo</span>
      </>
    ) : null}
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
export const TonightFilters = ({ moodId, onMood, juegos = null, trailing = null, className }: TonightFiltersProps) => (
  <div className={cn("flex flex-col gap-1", className)}>
    {/* `avatar-room`: the rail ends before Perfil's avatar on a phone (FIL-I60-1). */}
    {/* Without Extras the phone row leaves room for the «Inicio» pill (FIL-I85-1). */}
    <div className={cn("avatar-room flex items-center gap-2", !juegos && "max-sm:pl-[6.25rem]")}>
      {juegos ? (
        <>
          <JuegosButton fresh={juegos.fresh} />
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
