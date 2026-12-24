"use client";

import { useState, type ReactNode } from "react";
import { Sheet, SheetHandle } from "@/components/Sheet";

/** «Ver las 11»: what the result does not show at once, in a sheet. */
export const VerMas = ({ label, titulo, children }: { label: string; titulo: string; children: ReactNode }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="jg-vidrio jg-press" aria-haspopup="dialog" onClick={() => setOpen(true)} data-juego="ver-mas">
        {label}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} labelledBy="jg-ver-mas" align="bottom">
        <div className="jg jg-repaso">
          <SheetHandle className="mx-auto" />
          <h2 id="jg-ver-mas" className="jg-sf">
            {titulo}
          </h2>
          <div className="jg-repaso-lista" data-no-sheet-drag>
            {children}
          </div>
        </div>
      </Sheet>
    </>
  );
};
