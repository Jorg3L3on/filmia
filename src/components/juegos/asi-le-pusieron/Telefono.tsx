"use client";

/* eslint-disable @next/next/no-img-element -- posters come straight from TMDB at the size drawn: no optimizer in between. */

import { useState, type FormEvent, type ReactNode } from "react";
import { POSTER } from "@/components/juegos/asi-le-pusieron/Pantalla";
import { FinalTelefono } from "@/components/juegos/sala/Final";
import { MarcadorTelefono } from "@/components/juegos/sala/Marcador";
import { Espera, butacaDe, enLista, nombresDe } from "@/components/juegos/sala/Piezas";
import { useBorrador } from "@/components/juegos/sala/useBorrador";
import { useAviso } from "@/components/juegos/sala/useSala";
import "@/components/juegos/asi-le-pusieron/asi.css";
import { INVENTO_MAXIMO, type Accion, type Vista } from "@/lib/juegos/asi-le-pusieron/core";
import type { PropsTelefono } from "@/lib/juegos/sala/contrato";

/** A sentence's end: no second mark after a title that already closes with one («¡Huye!»). */
const punto = (texto: string) => (/[.!?…]$/.test(texto) ? texto : `${texto}.`);

const faltan = (n: number) => (n <= 0 ? "Mira la pantalla." : n === 1 ? "Falta una persona. Mira la pantalla." : `Faltan ${n}. Mira la pantalla.`);

/** «Así le pusieron» on one person's phone: here is where everyone answers. */
export const AsiTelefono = (props: PropsTelefono<Vista, Accion>) => {
  const { vista } = props;
  // Keyed by the step, and by whether this person is done with it: each arrives as new.
  const hecho = vista.juega && ((vista.paso === "inventa" && vista.mio != null) || (vista.paso === "vota" && vista.voto != null));
  return (
    <div key={`${vista.paso}:${vista.parte}:${vista.ronda}:${hecho ? "hecho" : "falta"}`} className="cr-paso cr-entra">
      <Paso {...props} />
    </div>
  );
};

const Paso = ({ vista, yo, butacas, enviar }: PropsTelefono<Vista, Accion>): ReactNode => {
  const [aviso, setAviso] = useAviso(vista);
  /** What was just tapped: marked at once, also on a slow signal. */
  const [tocada, setTocada] = useState<string | null>(null);

  const manda = async (accion: Accion) => {
    const respuesta = await enviar(accion);
    setAviso(respuesta.ok ? null : respuesta.error);
    setTocada(null);
  };

  if (!vista.juega) {
    if (vista.paso === "final") return <Espera yo={yo} titulo="Se acabó" texto="Mira la pantalla. Entras en la que sigue." />;
    return <Espera yo={yo} titulo="Entras en la siguiente" texto="Esta partida ya había empezado. Mira la pantalla." />;
  }

  const error = aviso ? (
    <p className="sl-error" role="alert">
      {aviso}
    </p>
  ) : null;

  switch (vista.paso) {
    case "elige":
      return (
        <>
          <p className="as-tel-sobre">En España le pusieron</p>
          <h2 className="jg-sf as-tel-titulo" data-largo={vista.es.length > 30 ? 2 : 1}>
            {vista.es}
          </h2>
          <p>{vista.mia ? "Puedes cambiarla hasta que se acabe el tiempo." : "¿Cuál película es?"}</p>
          <div className="as-posters">
            {vista.opciones.map((peli) => (
              <button key={peli.id} type="button" className="cr-toca" aria-pressed={(tocada ?? vista.mia) === peli.id} aria-label={`${peli.mx}${peli.anio ? `, ${peli.anio}` : ""}`} onClick={() => {
                  setTocada(peli.id);
                  void manda({ t: "elige", ronda: vista.ronda, peli: peli.id });
                }}>
                {peli.poster ? <img src={`${POSTER}${peli.poster}`} alt="" /> : <span>{peli.mx}</span>}
              </button>
            ))}
          </div>
          {error}
        </>
      );

    case "revela-poster": {
      const bien = vista.atinaron.includes(yo.id);
      return <Espera yo={yo} gesto={bien ? "ok" : "no"} cifra={bien} titulo={bien ? "+1" : vista.mia ? "No era esa" : "Se acabó el tiempo"} texto={punto(`${bien ? "Atinaste: es" : "Era"} ${vista.correcta.mx}`)} />;
    }

    case "marcador":
      return <MarcadorTelefono tabla={vista.tabla} yo={yo} butacas={butacas} nota={vista.parte === 2 ? "La última vale doble." : ""} />;

    case "inventa":
      if (vista.mio) return <Espera yo={yo} gesto="ok" titulo="Listo" texto={faltan(vista.faltan)} />;
      return <Inventa key={vista.ronda} paso={`asi:${yo.id}:${vista.parte}:${vista.ronda}:${vista.peli.mx}`} vista={vista} manda={manda} error={error} />;

    case "vota": {
      if (!vista.puedo) return <Espera yo={yo} titulo="Te toca mirar" texto="No hay otros inventos entre los que puedas escoger. Mira la pantalla." />;
      if (vista.voto) return <Espera yo={yo} gesto="ok" titulo="Listo" texto={faltan(vista.faltan)} />;
      const opciones = vista.opciones.filter((opcion) => !opcion.mia);
      return (
        <>
          <h2 className="jg-sf">¿Cuál es el de verdad?</h2>
          <p>{vista.peli.mx}</p>
          <div className="as-votos" data-muchas={opciones.length > 5 ? "" : undefined}>
            {opciones.map((opcion) => (
              <button key={opcion.id} type="button" className="cr-toca" aria-pressed={tocada === opcion.id} disabled={tocada != null} onClick={() => {
                  setTocada(opcion.id);
                  void manda({ t: "vota", ronda: vista.ronda, opcion: opcion.id });
                }}>
                {opcion.texto}
              </button>
            ))}
          </div>
          {error}
        </>
      );
    }

    case "revela-invento": {
      const gano = vista.gano[yo.id] ?? 0;
      const elegida = vista.opciones.find((opcion) => opcion.id === vista.voto);
      const mia = vista.opciones.find((opcion) => opcion.autores.includes(yo.id));
      const cayeron = mia ? nombresDe(butacas, mia.votos) : [];
      const partes = [
        elegida ? (elegida.real ? "Hallaste el de verdad." : `Caíste con el de ${enLista(nombresDe(butacas, elegida.autores))}.`) : "",
        cayeron.length === 1 ? `Con el tuyo cayó ${cayeron[0]}.` : cayeron.length > 1 ? `Con el tuyo cayeron ${enLista(cayeron)}.` : mia ? "Con el tuyo no cayó nadie." : "",
      ];
      return <Espera yo={yo} gesto={gano > 0 ? "ok" : "no"} cifra={gano > 0} titulo={gano > 0 ? `+${gano}` : "Nada"} texto={partes.filter(Boolean).join(" ") || "Mira la pantalla."} />;
    }

    case "final":
      return <FinalTelefono tabla={vista.tabla} yo={butacaDe(butacas, yo.id) ?? yo} />;
  }
};

const Inventa = ({ paso, vista, manda, error }: { paso: string; vista: Extract<Vista, { paso: "inventa" }>; manda: (accion: Accion) => Promise<void>; error: React.ReactNode }) => {
  const [texto, setTexto] = useBorrador(paso, INVENTO_MAXIMO);
  const [ocupado, setOcupado] = useState(false);

  const envia = async (evento?: FormEvent) => {
    evento?.preventDefault();
    if (ocupado || texto.trim().length === 0) return;
    setOcupado(true);
    await manda({ t: "inventa", ronda: vista.ronda, texto });
    setOcupado(false);
  };

  return (
    <form onSubmit={envia} className="cr-entra" style={{ display: "contents" }}>
      <div className="as-tel-peli">
        {vista.peli.poster ? <img src={`${POSTER}${vista.peli.poster}`} alt="" /> : null}
        <div>
          <b>{vista.peli.mx}</b>
          <small>Así se llama aquí</small>
        </div>
      </div>
      <h2 className="jg-sf sl-sobra">Inventa cómo le pusieron en España</h2>
      <textarea
        className="sl-ta cr-campo as-invento"
        aria-label="Tu invento"
        value={texto}
        maxLength={INVENTO_MAXIMO}
        enterKeyHint="send"
        autoCapitalize="sentences"
        onChange={(evento) => setTexto(evento.target.value.replace(/\n/g, " ").slice(0, INVENTO_MAXIMO))}
        onKeyDown={(evento) => {
          if (evento.key === "Enter") void envia(evento);
        }}
      />
      {vista.aviso === "real" ? (
        <p className="sl-error" role="alert">
          ¡Así se llama de verdad! Inventa otro para engañar a los demás.
        </p>
      ) : (
        error
      )}
      <button type="submit" className="cr-bt cr-ancho" disabled={ocupado || texto.trim().length === 0}>
        {ocupado ? "Mandando…" : "Mandar"}
      </button>
      <p className="sl-sobra">Tu invento se mezcla con el título de verdad. Ganas un punto por cada persona que caiga.</p>
    </form>
  );
};
