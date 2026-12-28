"use client";

import { useId } from "react";
import { CHAINS } from "@/components/cine/CinemaBadge";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { formatShortDay } from "@/lib/cine-core";
import { cn } from "@/lib/cn";
import { eyebrowClass, focusRing } from "@/lib/ui";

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
        <p className={eyebrowClass}>En cines desde el {formatShortDay(mxReleaseDate)}</p>
        <h3 id={titleId} className="mt-1 font-serif text-xl text-paper">
          ¿Dónde la ves?
        </h3>
        <p className="sr-only">{titleName}</p>
        <ul className="mt-4 divide-y divide-white/8 rounded-2xl border border-white/10 bg-white/[0.03]">
          {CHAINS.map((chain) => (
            <li key={chain.name}>
              <a
                href={chain.now}
                target="_blank"
                rel="noopener"
                className={cn("flex h-12 items-center justify-between gap-3 px-4 text-[15px] text-paper hover:bg-white/[0.04]", focusRing)}
              >
                <span className="font-medium">{chain.name}</span>
                <span className="text-sm text-fog">
                  {chain.name === "Cinemex" ? "abre la app" : "cartelera"} <span aria-hidden="true">↗</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-mist">Sin ciudad ni horarios: cada cadena te lleva a su cartelera.</p>
      </div>
    </Sheet>
  );
};
