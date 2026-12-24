"use client";

import { useHoja } from "@/components/juegos/monstruitos/ElegirMonstruito";
import { Ic } from "@/components/juegos/piezas/Ic";
import { Palomitas } from "@/components/juegos/piezas/Piezas";
import type { GrupoState } from "@/lib/juegos/grupo/core";
import { reglasDe, type Regla } from "@/lib/juegos/grupo/mesa";

const SELLO: Record<Regla["key"], "mas" | "cambio" | "imdb" | "reto" | "oscares" | null> = {
  bote: null,
  clasico: "mas",
  rebote: "cambio",
  dorada: "imdb",
  comodines: "reto",
  final: "oscares",
};

/**
 * «Cómo se juega» (FIL-I97): the rules of the partida on the table, five at most. It opens by itself
 * before the first partida in this browser and from the gear after that.
 */
export const GrupoReglas = ({ state, first, onClose }: { state: GrupoState; first?: boolean; onClose: () => void }) => {
  const panel = useHoja(onClose);
  const reglas = reglasDe(state);
  return (
    <div className="jg-hoja-capa" data-grupo="reglas">
      <button type="button" className="jg-hoja-cierra" aria-label="Cerrar las reglas" tabIndex={-1} onClick={onClose} />
      <section ref={panel} role="dialog" aria-modal="true" aria-labelledby="jg-reglas" tabIndex={-1} className="jg-hoja jg-reglamento" data-hoja="">
        <header>
          <h2 id="jg-reglas" className="jg-sf">
            Cómo se juega
          </h2>
          <button type="button" className="jg-vidrio jg-redondo jg-press" aria-label="Cerrar las reglas" onClick={onClose}>
            <Ic name="x" />
          </button>
        </header>
        <ol>
          {reglas.map((regla) => {
            const sello = SELLO[regla.key];
            return (
              <li key={regla.key} data-regla={regla.key}>
                <i aria-hidden="true">{sello ? <Ic name={sello} size={24} /> : <Palomitas nivel={4} />}</i>
                <span>
                  <b>{regla.title}</b>
                  {regla.text}
                </span>
              </li>
            );
          })}
        </ol>
        <button type="button" className="jg-cristal jg-press jg-ancho" onClick={onClose} data-grupo="reglas-listo">
          {first ? "¡A jugar!" : "Entendido"}
        </button>
      </section>
    </div>
  );
};
