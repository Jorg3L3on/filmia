"use client";

import { focusRing } from "@/lib/ui";
import { cn } from "@/lib/cn";

/** The event the list's last row sends and `YearTopEditar` listens for, to open «Agregar película». */
export const ABRIR_AGREGAR = "year-top:agregar";

/** The row that closes the list: «Agrega tu número 15». It opens the add sheet, which is always open to more. */
export const YearTopAgregarFila = ({ rank, label, line }: { rank: number; label: string; line: string }) => (
  <button type="button" onClick={() => window.dispatchEvent(new Event(ABRIR_AGREGAR))} className={cn("press-scale flex min-h-[66px] w-full items-center gap-3 rounded-lg py-1.5 text-left", focusRing)}>
    <span className="w-[26px] shrink-0 text-center font-serif text-[1.625rem] font-semibold leading-none text-cine tabular-nums">{rank}</span>
    <span className="mejor-hueco grid h-[54px] w-9 shrink-0 place-items-center rounded-md text-cine">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" className="size-4" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
    </span>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="text-[0.9375rem] font-semibold text-paper">{label}</span>
      <span className="text-xs text-fog">{line}</span>
    </span>
  </button>
);
