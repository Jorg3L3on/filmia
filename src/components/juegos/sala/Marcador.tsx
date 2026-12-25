"use client";

import type { CSSProperties } from "react";
import { Monstruito, butaca as tonoDe } from "@/components/juegos/monstruitos/Monstruito";
import { Espera, butacaDe, puntos } from "@/components/juegos/sala/Piezas";
import type { Butaca, Fila } from "@/lib/juegos/sala/contrato";

/**
 * The room's scoreboard (FIL-107), the same for every game: bars on the shared screen, and on each
 * phone where that person stands and who is closest.
 */
export const MarcadorPantalla = ({ titulo, tabla, butacas }: { titulo: string; tabla: readonly Fila[]; butacas: readonly Butaca[] }) => {
  const mayor = Math.max(1, ...tabla.map((fila) => fila.puntos));
  return (
    <main className="sl-marca">
      <h1 className="jg-sf">{titulo}</h1>
      <ol data-filas={tabla.length}>
        {tabla.map((fila) => {
          const quien = butacaDe(butacas, fila.id);
          if (!quien) return null;
          return (
            <li key={fila.id} className="cr-tarjeta" style={{ width: `${40 + (60 * fila.puntos) / mayor}%`, "--cr-c": tonoDe(quien.seat).hondo } as CSSProperties}>
              <Monstruito critter={quien.critter} seat={quien.seat} gesto={fila.puntos === mayor && fila.puntos > 0 ? "ok" : "n"} busto />
              <span>{quien.nombre}</span>
              <b className="jg-sf jg-num">{fila.puntos}</b>
            </li>
          );
        })}
      </ol>
    </main>
  );
};

/** `nota`: what is still to come, e.g. «La última vale doble.» */
export const MarcadorTelefono = ({ tabla, yo, butacas, nota = "" }: { tabla: readonly Fila[]; yo: Butaca; butacas: readonly Butaca[]; nota?: string }) => {
  const indice = tabla.findIndex((fila) => fila.id === yo.id);
  const mia = tabla[indice];
  if (!mia) return <Espera yo={yo} titulo="El marcador" texto="Mira la pantalla." />;
  const lugar = 1 + tabla.filter((fila) => fila.puntos > mia.puntos).length;
  const nombre = (fila: Fila | undefined) => butacaDe(butacas, fila?.id)?.nombre ?? "alguien";
  const con = (texto: string) => (nota ? `${texto} ${nota}` : texto);
  if (lugar === 1) {
    const iguales = tabla.filter((fila) => fila.id !== yo.id && fila.puntos === mia.puntos);
    const sigue = tabla.find((fila) => fila.puntos < mia.puntos);
    if (iguales.length > 0) return <Espera yo={yo} titulo="Vas empatando" texto={con(`Tú y ${nombre(iguales[0])} van iguales, con ${puntos(mia.puntos)}.`)} />;
    return <Espera yo={yo} gesto="ok" titulo="Vas ganando" texto={sigue ? con(`Te sigue ${nombre(sigue)}, a ${puntos(mia.puntos - sigue.puntos)}.`) : nota} />;
  }
  const arriba = tabla
    .slice()
    .reverse()
    .find((fila) => fila.puntos > mia.puntos);
  return <Espera yo={yo} titulo={`Vas en ${lugar}.º`} texto={con(`A ${puntos((arriba?.puntos ?? mia.puntos) - mia.puntos)} de ${nombre(arriba)}.`)} />;
};
