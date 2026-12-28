"use client";

import { useId } from "react";
import { CHAINS } from "@/components/cine/CinemaBadge";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { formatShortDay } from "@/lib/cine-core";
import { cn } from "@/lib/cn";
import { buttonClass } from "@/lib/ui";

/** The two chains' carteleras (no city, no showtimes: FIL-I17). The ficha's chip and Cine share it. */
export const HorariosSheet = ({
  open,
  onClose,
  mxReleaseDate,
  titleName,
}: {
  open: boolean;
  onClose: () => void;
  mxReleaseDate: string;
  titleName: string;
}) => {
  const titleId = useId();
  return (
    <Sheet open={open} onClose={onClose} labelledBy={titleId} align="bottom" layer="top" portal>
      <SheetHandle className="mt-3" />
      <div className="px-5 pb-6 pt-2">
        <p className="text-sm font-medium text-[#c4cad1]">En cines desde el {formatShortDay(mxReleaseDate)}</p>
        <h3 id={titleId} className="mt-1 font-serif text-xl text-paper">
          ¿Dónde la ves?
        </h3>
        <p className="sr-only">{titleName}</p>
        <div className="mt-4 flex flex-col gap-2.5">
          {CHAINS.map((chain) => (
            <a key={chain.name} href={chain.now} target="_blank" rel="noopener" className={cn(buttonClass({ variant: "secondary", size: "lg" }), "w-full justify-between")}>
              {chain.name}
              <span className="text-sm font-medium text-[#dfe3e7]">
                {chain.name === "Cinemex" ? "abre la app" : "cartelera"} <span aria-hidden="true">↗</span>
              </span>
            </a>
          ))}
        </div>
        <p className="mt-3.5 text-sm leading-5 text-[#c4cad1]">Sin ciudad ni horarios: cada cadena te lleva a su cartelera.</p>
      </div>
    </Sheet>
  );
};
