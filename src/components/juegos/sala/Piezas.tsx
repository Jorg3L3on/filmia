"use client";

import type { ReactNode } from "react";
import { Monstruito, butaca as tonoDe, type Gesto } from "@/components/juegos/monstruitos/Monstruito";
import { useFalta } from "@/components/juegos/sala/useSala";
import type { Butaca } from "@/lib/juegos/sala/contrato";

/** «Ana», «Ana y Beto», «Ana, Beto y Caro». */
export const enLista = (nombres: readonly string[]) => (nombres.length <= 1 ? (nombres[0] ?? "") : `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}`);

export const butacaDe = (butacas: readonly Butaca[], id: string | null | undefined) => butacas.find((cada) => cada.id === id);

export const nombresDe = (butacas: readonly Butaca[], ids: readonly string[]) => ids.map((id) => butacaDe(butacas, id)?.nombre).filter((nombre): nombre is string => nombre != null);

export const puntos = (n: number) => (n === 1 ? "1 punto" : `${n} puntos`);

/** A phone that only waits: its monstruito, a big line and a small one. */
export const Espera = ({ yo, gesto = "n", titulo, texto, lugar, final = false, cifra = false, children }: { yo: Butaca; gesto?: Gesto; titulo: string; texto?: ReactNode; lugar?: string; final?: boolean; /** The title is a number of points: drawn bigger. */ cifra?: boolean; children?: ReactNode }) => (
  <div className={final ? "sl-espera sl-espera--final" : "sl-espera"} data-cifra={cifra ? "" : undefined} aria-live="polite">
    <Monstruito critter={yo.critter} seat={yo.seat} gesto={gesto} busto />
    {lugar ? <p className="sl-lugar">{lugar}</p> : null}
    <h2 className="jg-sf">{titulo}</h2>
    {texto ? <p>{texto}</p> : null}
    {children}
  </div>
);

/** From here down the clock hurries: it changes color and beats. */
const APURO = 5;

/** The step's clock as a line of light on the bottom edge. */
export const BarraReloj = ({ reloj, ahora }: { reloj: { hasta: number; total: number } | null | undefined; ahora: () => number }) => {
  const falta = useFalta(reloj, ahora);
  if (!falta) return null;
  return <span className="sl-reloj" data-apuro={falta.segundos <= APURO ? "" : undefined} style={{ transform: `scaleX(${falta.parte})` }} />;
};

/** The step's clock as «0:12», for a phone's header. */
export const CifraReloj = ({ reloj, ahora }: { reloj: { hasta: number; total: number }; ahora: () => number }) => {
  const falta = useFalta(reloj, ahora);
  if (!falta) return null;
  return (
    <span className="jg-num" data-reloj="" data-apuro={falta.segundos <= APURO ? "" : undefined} aria-label={`Quedan ${falta.segundos} segundos`}>
      {Math.floor(falta.segundos / 60)}:{String(falta.segundos % 60).padStart(2, "0")}
    </span>
  );
};

/** Who is done with a step, along the bottom of the shared screen. Done turns the pill white. */
export const Listos = ({ butacas, listos, hecho = "Listo", falta, className }: { butacas: readonly Butaca[]; listos: readonly string[]; hecho?: string; falta: string; className?: string }) => (
  <ol className={className} aria-label="Quién ya terminó">
    {butacas.map((cada) => {
      const ya = listos.includes(cada.id);
      return (
        <li key={cada.id} data-listo={ya ? "" : undefined}>
          <Monstruito critter={cada.critter} seat={cada.seat} gesto={ya ? "ok" : "n"} busto />
          <span>{ya ? hecho : falta}</span>
          <b>{cada.nombre}</b>
        </li>
      );
    })}
  </ol>
);

export { tonoDe };
