"use client";

import { useId, type ReactNode } from "react";
import type { DichoDeFila } from "@/app/actions/filas";
import { CloseDisc } from "@/components/ficha/CloseDisc";
import { PersonFaceCircle } from "@/components/ficha/PersonFace";
import { Abajo, ListaMas, Luna, Mas } from "@/components/para-ti/filas/piezas";
import { PosterImage } from "@/components/PosterImage";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { cn } from "@/lib/cn";
import type { FilaVista } from "@/lib/filas/types";
import { focusRing } from "@/lib/ui";

/** The «···» of a row: more of it, less of it, a rest, or a list of one's own. */
export const MenuFila = ({ fila, onClose, onDecir, onGuardar }: { fila: FilaVista | null; onClose: () => void; onDecir: (fila: FilaVista, dicho: DichoDeFila) => void; onGuardar: (fila: FilaVista) => void }) => {
  const titleId = useId();
  const poster = fila?.semilla?.posterPath ?? fila?.estreno?.posterPath ?? fila?.titles[0]?.posterPath ?? null;
  const face = fila?.cara ?? fila?.gente?.[0];
  const option = (icon: ReactNode, label: string, onClick: () => void) => (
    <button type="button" className={cn("fl-opcion", focusRing)} onClick={onClick}>
      {icon}
      {label}
    </button>
  );
  return (
    <Sheet open={fila != null} onClose={onClose} labelledBy={titleId}>
      <div className="fl-menu" data-para-ti="menu-fila">
        <SheetHandle className="mx-auto" />
        {fila ? (
          <>
            <div className="fl-menu-cabeza">
              {face ? (
                <PersonFaceCircle name={face.name} profilePath={face.profilePath} className="size-[72px]" sizes="72px" initialsClassName="text-lg" />
              ) : (
                <span className="fl-menu-poster">
                  <PosterImage name="" posterPath={poster} ratio="fill" sizes="84px" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                {fila.why ? <p className="fl-porque">{fila.why}</p> : null}
                <h2 id={titleId} className="fl-menu-titulo">
                  {fila.title}
                </h2>
              </div>
              <CloseDisc onClick={onClose} />
            </div>
            {option(<Mas />, "Más de esto", () => onDecir(fila, "mas"))}
            {option(<Abajo />, "Menos de esto", () => onDecir(fila, "menos"))}
            {option(<Luna />, "Descansar esta fila", () => onDecir(fila, "descansa"))}
            {fila.titles.length > 0 ? option(<ListaMas />, "Guardar como lista", () => onGuardar(fila)) : null}
          </>
        ) : null}
      </div>
    </Sheet>
  );
};
