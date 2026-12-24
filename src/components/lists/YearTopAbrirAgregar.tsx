"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** The event the page's free places send and `YearTopEditar` listens for, to open «Agregar películas». */
export const ABRIR_AGREGAR = "year-top:agregar";

/** Anything on the page that opens the add sheet: the row «Agrega tu número 15», a free place of the podium. */
export const AbrirAgregar = ({ className, label, children }: { className?: string; label?: string; children: ReactNode }) => (
  <button type="button" onClick={() => window.dispatchEvent(new Event(ABRIR_AGREGAR))} aria-label={label} className={cn("press-scale", className, focusRing)}>
    {children}
  </button>
);
