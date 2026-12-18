"use client";

import type { RecentFicha } from "@/lib/history/types";

/**
 * «Abriste hace poco» (FIL-IDEA44 step 2): the last fichas opened, newest first.
 * Skeleton: the mounted, titled row; hidden while it has nothing. Step 2 draws the posters.
 */
export const OpenedFichasRow = ({ fichas }: { fichas: RecentFicha[] }) => {
  if (fichas.length === 0) {
    return null;
  }
  return (
    <section data-history="fichas" id="buscar-historial-fichas" aria-labelledby="buscar-historial-fichas-titulo" className="space-y-3">
      <h2 id="buscar-historial-fichas-titulo" className="text-[11px] font-medium uppercase tracking-[0.2em] text-mist">
        Abriste hace poco
      </h2>
    </section>
  );
};
