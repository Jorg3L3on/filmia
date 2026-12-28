"use client";

import type { MouseEvent } from "react";
import { SAGA_SECTION_ID, type Saga } from "@/lib/saga";
import { sagaCleanName } from "@/lib/saga/look-core";

/**
 * «Saga <nombre> · parte X de Y» under the ratings (FIL-I77-4): tapping it
 * scrolls to `SAGA_SECTION_ID`, smoothly unless the person asked for reduced
 * motion. A plain anchor underneath, so it still jumps without JS. Only drawn
 * when the film has a saga (`SagaPillSlot` renders nothing otherwise). The
 * name is the header's clean one (`sagaCleanName`, FIL-IDEA39).
 */
export const sagaPillLabel = (saga: Pick<Saga, "name" | "currentPart" | "parts">) =>
  `Saga ${sagaCleanName(saga)} · parte ${saga.currentPart} de ${saga.parts.length}`;

export default function SagaPill({ saga }: { saga: Saga }) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById(SAGA_SECTION_ID);
    if (!target) {
      return;
    }
    event.preventDefault();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    history.replaceState(null, "", `#${SAGA_SECTION_ID}`);
  };

  return (
    <div className="mt-3 flex min-w-0 max-w-full justify-center sm:justify-start">
      <a
        href={`#${SAGA_SECTION_ID}`}
        onClick={onClick}
        className="vidrio vidrio-toque inline-flex min-h-9 max-w-full flex-wrap items-center justify-center gap-x-1.5 px-3.5 py-1.5 text-sm font-medium backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper/70"
      >
        <SagaGlyph />
        {/* What does not fit in one line drops to the next: nothing is cut. */}
        <span className="min-w-0 text-center [overflow-wrap:anywhere]">
          Saga <span className="font-semibold">{sagaCleanName(saga)}</span>
        </span>
        <span className="whitespace-nowrap text-white/80">· parte {saga.currentPart} de {saga.parts.length}</span>
        <span aria-hidden="true" className="text-white/80">↓</span>
      </a>
    </div>
  );
}

const SagaGlyph = () => (
  <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <rect x="3" y="5" width="5" height="14" rx="1" />
    <rect x="9.5" y="5" width="5" height="14" rx="1" />
    <rect x="16" y="5" width="5" height="14" rx="1" />
  </svg>
);
