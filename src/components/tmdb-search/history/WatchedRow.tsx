"use client";

import type { RecentWatch } from "@/lib/history/types";

/**
 * «Lo último que viste» (FIL-IDEA44 step 4): the newest Diario entries, with date and rating.
 * Skeleton: the mounted, titled row; hidden while it has nothing. Step 4 draws the posters.
 */
export const WatchedRow = ({ watched }: { watched: RecentWatch[] }) => {
  if (watched.length === 0) {
    return null;
  }
  return (
    <section data-history="vistas" id="buscar-historial-visto" aria-labelledby="buscar-historial-visto-titulo" className="space-y-3">
      <h2 id="buscar-historial-visto-titulo" className="text-[11px] font-medium uppercase tracking-[0.2em] text-mist">
        Lo último que viste
      </h2>
    </section>
  );
};
