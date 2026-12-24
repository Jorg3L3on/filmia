"use client";

/* eslint-disable @next/next/no-img-element -- posters come straight from TMDB at the size drawn: no optimizer in between. */

import type { ReactNode } from "react";
import { PAUSA } from "@/components/juegos/Cristal";
import { Monstruito } from "@/components/juegos/monstruitos/Monstruito";
import { Ic } from "@/components/juegos/piezas/Ic";
import { FinalPantalla } from "@/components/juegos/sala/Final";
import { MarcadorPantalla } from "@/components/juegos/sala/Marcador";
import { Listos, butacaDe, enLista, nombresDe } from "@/components/juegos/sala/Piezas";
import "@/components/juegos/asi-le-pusieron/asi.css";
import type { Vista } from "@/lib/juegos/asi-le-pusieron/core";
import type { Butaca, PropsPantalla } from "@/lib/juegos/sala/contrato";

export const POSTER = "https://image.tmdb.org/t/p/w342";

const NUMEROS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete"];
const numero = (n: number) => NUMEROS[n] ?? String(n);

/** How long a title is, for the size it is drawn at: 1 (short) to 4. */
const largo = (texto: string) => (texto.length <= 14 ? 1 : texto.length <= 26 ? 2 : texto.length <= 44 ? 3 : 4);

const Marca = ({ vista }: { vista: Vista }) => (
  <p className="as-marca">
    <b className="jg-sf">Así le pusieron</b>
    {vista.parte === 1 ? "Primera parte" : "Segunda parte"} · {vista.ronda + 1} de {vista.rondas}
    {vista.doble ? <span className="as-doble">Vale doble</span> : null}
  </p>
);

/** The film's poster at the left. Its name here goes under it, except where the row of players needs the room. */
const Peli = ({ peli, sinNombre }: { peli: { mx: string; poster: string | null; anio: number | null }; sinNombre?: boolean }) => (
  <>
    {/* The light of the screen comes from the film: its own poster, out of focus, behind everything. */}
    {peli.poster ? <img className="cr-ambiente" src={`${POSTER}${peli.poster}`} alt="" aria-hidden="true" /> : null}
    <div className="as-peli cr-sube">
      {peli.poster ? <img className="as-poster" src={`${POSTER}${peli.poster}`} alt="" /> : <span className="as-poster" />}
      {sinNombre ? null : (
        <p>
          Aquí se llama
          <b>
            {peli.mx}
            {peli.anio ? ` (${peli.anio})` : ""}
          </b>
        </p>
      )}
    </div>
  </>
);

const Caras = ({ butacas, ids, gesto }: { butacas: readonly Butaca[]; ids: readonly string[]; gesto: "ok" | "no" }) => (
  <span aria-hidden="true">
    {ids.map((id) => {
      const quien = butacaDe(butacas, id);
      return quien ? <Monstruito key={id} critter={quien.critter} seat={quien.seat} gesto={gesto} busto /> : null;
    })}
  </span>
);

/** «Así le pusieron» on the screen everybody looks at. It shows; nobody answers here. */
export const AsiPantalla = (props: PropsPantalla<Vista>) => {
  const { vista } = props;
  // Keyed by the step: each one arrives as new, so what it brings rises again.
  return (
    <div key={`${vista.paso}:${vista.parte}:${vista.ronda}`} className="cr-paso">
      {paso(props)}
    </div>
  );
};

const paso = ({ vista, butacas }: PropsPantalla<Vista>): ReactNode => {
  const jugadores = vista.jugadores.flatMap((id) => butacaDe(butacas, id) ?? []);

  switch (vista.paso) {
    case "elige":
      return (
        <>
          <Marca vista={vista} />
          <main className="as-pregunta cr-entra">
            <p className="as-sobre">En España le pusieron</p>
            <h1 className="jg-sf" data-largo={largo(vista.es)}>
              {vista.es}
            </h1>
            <p className="as-pide">¿Cuál película es? Escojan el póster en su teléfono.</p>
          </main>
          <Listos className="sl-listos as-abajo" butacas={jugadores} listos={vista.listos} falta="Escoge…" />
        </>
      );

    case "revela-poster":
      return (
        <>
          <Marca vista={vista} />
          <Peli peli={vista.correcta} sinNombre />
          <main className="as-lado as-lado--alto cr-entra">
            <p className="as-sobre">En España le pusieron</p>
            <h1 className="jg-sf" data-grande={largo(vista.es)}>
              {vista.es}
            </h1>
            <p className="as-aqui">
              Aquí se llama <b>{vista.correcta.mx}</b>
              {vista.correcta.anio ? ` (${vista.correcta.anio})` : ""}
            </p>
            <p className="as-pide">{vista.atinaron.length === 0 ? "Nadie atinó." : `${enLista(nombresDe(butacas, vista.atinaron))} ${vista.atinaron.length === 1 ? "atinó" : "atinaron"}: +1.`}</p>
          </main>
          <ol className="sl-listos as-abajo" aria-label="Quién atinó" style={PAUSA}>
            {jugadores.map((cada) => {
              const bien = vista.atinaron.includes(cada.id);
              return (
                <li key={cada.id}>
                  <Monstruito critter={cada.critter} seat={cada.seat} gesto={bien ? "ok" : "no"} busto />
                  <span className="cr-sello" data-tono={bien ? "bien" : "mal"}>
                    {bien ? "+1" : "No"}
                  </span>
                  <b>{cada.nombre}</b>
                </li>
              );
            })}
          </ol>
        </>
      );

    case "marcador":
      return <MarcadorPantalla titulo={vista.titulo} tabla={vista.tabla} butacas={butacas} />;

    case "inventa":
      return (
        <>
          <Marca vista={vista} />
          <Peli peli={vista.peli} sinNombre />
          <main className="as-lado as-lado--alto cr-entra">
            <p className="as-sobre">Aquí se llama{vista.peli.anio ? ` · ${vista.peli.anio}` : ""}</p>
            <h1 className="jg-sf" data-grande={largo(vista.peli.mx)}>
              {vista.peli.mx}
            </h1>
            <p className="as-pide">¿Cómo le pusieron en España? Invéntenlo en su teléfono: gana quien engañe a más.</p>
          </main>
          <Listos className="sl-listos as-abajo" butacas={jugadores} listos={vista.listos} falta="Escribe…" />
        </>
      );

    case "vota":
      return (
        <>
          <Marca vista={vista} />
          <Peli peli={vista.peli} />
          <main className="as-lado">
            <h1 className="jg-sf">Uno es el de verdad. Voten en su teléfono</h1>
            <ol className="as-opciones cr-entra" data-filas={vista.opciones.length}>
              {vista.opciones.map((opcion) => (
                <li key={opcion.id}>
                  <div>
                    <b className="jg-sf">{opcion.texto}</b>
                  </div>
                </li>
              ))}
            </ol>
          </main>
        </>
      );

    case "revela-invento": {
      const vale = vista.doble ? 2 : 1;
      return (
        <>
          <Marca vista={vista} />
          <Peli peli={vista.peli} />
          <main className="as-lado">
            <h1 className="jg-sf">¿Cómo le pusieron en España?</h1>
            <ol className="as-opciones" data-filas={vista.opciones.length} data-destape="" style={PAUSA}>
              {vista.opciones.map((opcion) => {
                const quienes = nombresDe(butacas, opcion.votos);
                const autores = nombresDe(butacas, opcion.autores);
                const detalle = opcion.real
                  ? `El de verdad · ${quienes.length === 0 ? "Nadie atinó" : `${enLista(quienes)} ${quienes.length === 1 ? "atinó" : "atinaron"}: +${2 * vale}`}`
                  : `${autores.length > 1 ? "Lo inventaron" : "Lo inventó"} ${enLista(autores)} · ${
                      quienes.length === 0 ? "Nadie cayó" : quienes.length === 1 ? `Cayó ${quienes[0]}: +${vale}` : `Cayeron ${numero(quienes.length)}: +${quienes.length * vale}`
                    }`;
                return (
                  <li key={opcion.id} data-tono={opcion.real ? "real" : "invento"}>
                    {opcion.real ? <Ic name="ok" size={34} className="cr-sello" /> : null}
                    <div>
                      <b className="jg-sf">{opcion.texto}</b>
                      <small className="cr-sube">{detalle}</small>
                    </div>
                    <Caras butacas={butacas} ids={opcion.votos} gesto={opcion.real ? "ok" : "no"} />
                  </li>
                );
              })}
            </ol>
          </main>
        </>
      );
    }

    case "final":
      return <FinalPantalla tabla={vista.tabla} butacas={butacas} />;
  }
};
