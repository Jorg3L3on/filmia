import type { ReactNode } from "react";

/**
 * The layout of Extras' portada (FIL-IDEA37): the «Juega ahora» card, the three compact lists and
 * the closing line. One column on a phone; on desktop the card left and the lists right.
 */
export const PortadaLayout = ({ juegaAhora, listas, linea }: { juegaAhora: ReactNode; listas: ReactNode; linea: ReactNode }) => (
  <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8" data-juegos="portada">
    <div className="lg:sticky lg:top-4">{juegaAhora}</div>
    <div className="flex flex-col gap-5">{listas}</div>
    <div className="lg:col-span-2">{linea}</div>
  </div>
);
