"use client";

import type { RecentPerson } from "@/lib/history/types";

/**
 * «Personas que viste» (FIL-IDEA44 step 3): the last people whose page was opened, with their role.
 * Skeleton: the mounted, titled row; hidden while it has nothing. Step 3 draws the faces.
 */
export const PeopleRow = ({ people }: { people: RecentPerson[] }) => {
  if (people.length === 0) {
    return null;
  }
  return (
    <section data-history="personas" id="buscar-historial-personas" aria-labelledby="buscar-historial-personas-titulo" className="space-y-3">
      <h2 id="buscar-historial-personas-titulo" className="text-[11px] font-medium uppercase tracking-[0.2em] text-mist">
        Personas que viste
      </h2>
    </section>
  );
};
