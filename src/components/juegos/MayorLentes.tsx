"use client";

import Link from "next/link";
import { Ic, type IcName } from "@/components/juegos/piezas/Ic";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { cn } from "@/lib/cn";
import { MAYOR_LENS_IDS, MAYOR_LENSES, MAYOR_PATH, type MayorLensId } from "@/lib/juegos/mayor/core";
import { focusRing } from "@/lib/ui";

/** The number Mayor o menor asks about: the pill in the header and the sheet to change it (FIL-I56-4). */

const ICONOS: Record<MayorLensId, IcName> = { imdb: "imdb", year: "estreno", runtime: "duracion", critica: "nominaciones" };

export const LensPill = ({ label, onOpen, open }: { label: string; onOpen: () => void; open: boolean }) => (
  <button type="button" onClick={onOpen} aria-haspopup="dialog" aria-expanded={open} aria-label={`Dato: ${label}. Cambiar de dato`} className="jg-pildora jg-press" data-mayor="pildora">
    {label}
    <Ic name="baja" size={14} />
  </button>
);

export const LensSheet = ({ open, onClose, current, records }: { open: boolean; onClose: () => void; current: MayorLensId; records: Partial<Record<MayorLensId, number>> }) => (
  <Sheet open={open} onClose={onClose} labelledBy="mayor-lentes-titulo" align="bottom">
    <div className="jg flex flex-col px-5 pb-4 pt-3" data-mayor="lentes">
      <SheetHandle className="mx-auto" />
      <h2 id="mayor-lentes-titulo" className="jg-sf mb-3 mt-2 text-[28px] leading-tight">
        ¿Con qué jugamos?
      </h2>
      <ul>
        {MAYOR_LENS_IDS.map((id) => {
          const best = records[id] ?? 0;
          const active = id === current;
          return (
            <li key={id} className="border-t border-white/[0.14] first:border-t-0">
              <Link
                href={id === "imdb" ? MAYOR_PATH : `${MAYOR_PATH}?lente=${id}`}
                onClick={onClose}
                aria-current={active ? "true" : undefined}
                className={cn("jg-press flex min-h-[4.5rem] items-center gap-3.5 rounded-xl py-2.5 text-left", focusRing)}
                data-lente={id}
              >
                <span className={cn("grid size-12 shrink-0 place-items-center rounded-full", active ? "bg-[#f0f2f4] text-[#14181d]" : "bg-white/10 text-white")}>
                  <Ic name={ICONOS[id]} size={22} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="text-[17px] font-semibold">{MAYOR_LENSES[id].label}</b>
                  <span className="text-[15px] leading-snug text-[#c4cad1]">{MAYOR_LENSES[id].line}</span>
                </span>
                {best > 0 ? (
                  <span className="flex shrink-0 flex-col items-end">
                    <span className="jg-sf jg-num text-[26px] leading-none text-[#ffd874]">{best}</span>
                    <span className="text-[13px] text-[#c4cad1]">récord</span>
                  </span>
                ) : (
                  <span className="shrink-0 text-[15px] font-semibold text-[#ffd874]">Estrénalo</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-center text-[13px] text-[#c4cad1]">Cada dato guarda su propio récord.</p>
    </div>
  </Sheet>
);
