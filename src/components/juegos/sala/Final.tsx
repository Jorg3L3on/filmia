"use client";

import type { CSSProperties } from "react";
import { Confeti } from "@/components/juegos/Cristal";
import { Monstruito, butaca as tonoDe } from "@/components/juegos/monstruitos/Monstruito";
import { Espera, butacaDe, enLista } from "@/components/juegos/sala/Piezas";
import type { Butaca, Premio } from "@/lib/juegos/sala/contrato";

/**
 * The room's final (FIL-107), the same for every game: whoever won takes the shared screen, their
 * color as the tint behind the glass, and everyone gets an award. Two people with the same points both win.
 */
export const FinalPantalla = ({ tabla, butacas }: { tabla: readonly Premio[]; butacas: readonly Butaca[] }) => {
  const con = tabla.flatMap((fila) => {
    const quien = butacaDe(butacas, fila.id);
    return quien ? [{ ...fila, quien }] : [];
  });
  const ganan = con.filter((fila) => fila.lugar === 1);
  const resto = con.filter((fila) => fila.lugar !== 1);
  const primero = ganan[0];
  if (!primero) return null;
  const nombres = enLista(ganan.map((fila) => fila.quien.nombre));
  const titulo = ganan.length === 1 ? `Gana ${nombres}` : `Ganan ${nombres}`;
  return (
    <>
      <div className="sl-lleno" style={{ "--cr-c": tonoDe(primero.quien.seat).hondo } as CSSProperties} />
      <Confeti />
      <main className="sl-gana cr-entra">
        <p>{ganan.length === 1 ? `${primero.premio}: ${primero.razonEl}` : `Empate en ${primero.puntos}: ganan ${ganan.length === 2 ? "las dos personas" : `las ${ganan.length}`}`}</p>
        <h1 className="jg-sf" data-largo={titulo.length > 26 ? 3 : titulo.length > 13 ? 2 : 1}>
          {titulo}
        </h1>
      </main>
      <div className="sl-ganador" data-varios={ganan.length > 1 ? "" : undefined} aria-hidden="true">
        {ganan.slice(0, 3).map((fila) => (
          <Monstruito key={fila.id} critter={fila.quien.critter} seat={fila.quien.seat} gesto="ok" busto />
        ))}
      </div>
      <ul className="sl-premios cr-entra" data-cuantos={resto.length} aria-label="Los premios">
        {resto.map((fila) => (
          <li key={fila.id} className="cr-tarjeta" style={{ "--cr-c": tonoDe(fila.quien.seat).hondo } as CSSProperties}>
            <b className="jg-sf">{fila.premio}</b>
            <span>
              {fila.quien.nombre}, {fila.razonEl}
            </span>
            <Monstruito critter={fila.quien.critter} seat={fila.quien.seat} gesto={fila.gesto} busto />
          </li>
        ))}
      </ul>
    </>
  );
};

export const FinalTelefono = ({ tabla, yo }: { tabla: readonly Premio[]; yo: Butaca }) => {
  const mia = tabla.find((fila) => fila.id === yo.id);
  if (!mia) return <Espera yo={yo} titulo="Se acabó" texto="Mira la pantalla." />;
  const empate = mia.lugar === 1 && tabla.filter((fila) => fila.lugar === 1).length > 1;
  const lugar = mia.lugar === 1 ? `${empate ? "Empataste arriba" : "Ganaste"} con ${mia.puntos}` : `Quedaste en ${mia.lugar}.º con ${mia.puntos}`;
  return <Espera yo={yo} gesto={mia.gesto} final lugar={lugar} titulo={mia.premio} texto={mia.razonTu} />;
};
