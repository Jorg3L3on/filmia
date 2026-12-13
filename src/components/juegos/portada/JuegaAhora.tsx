import type { ReactNode } from "react";

/**
 * The slot for the big «Juega ahora» card on top of Extras (FIL-IDEA37). Step 1 only holds its
 * place and the retos waiting for the person; step 2 fills it with the card that picks between a
 * reto, the daily still to play, the day's close and the first-time invitation.
 */
export const JuegaAhora = ({ children }: { children?: ReactNode }) => (
  <section aria-label="Juega ahora" className="flex min-h-[12rem] flex-col gap-3 rounded-[1.5rem] border border-dashed border-line p-3" data-juegos="juega-ahora">
    {children}
  </section>
);
