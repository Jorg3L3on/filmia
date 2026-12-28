"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useForma, useMano } from "@/components/juegos/grupo/forma";
import { Elenco, Monstruito, butaca as tonoDe } from "@/components/juegos/monstruitos/Monstruito";
import { Ic } from "@/components/juegos/piezas/Ic";
import { BarraReloj, butacaDe } from "@/components/juegos/sala/Piezas";
import { Qr } from "@/components/juegos/sala/Qr";
import { piezasDe } from "@/components/juegos/sala/juegos";
import { useDespierta } from "@/components/juegos/sala/useDespierta";
import { useAviso, useSala } from "@/components/juegos/sala/useSala";
import "@/components/juegos/juegos.css";
import "@/components/juegos/cristal.css";
import "@/components/juegos/grupo/grupo.css";
import "@/components/juegos/sala/sala.css";
import type { VistaBase } from "@/lib/juegos/sala/contrato";
import { numero, type Foto, type Orden } from "@/lib/juegos/sala/core";

/** The step a game is on, whatever each one calls it. */
const pasoDe = (vista: unknown) => {
  const { paso, parte, ronda, phase, card } = (vista ?? {}) as { paso?: string; parte?: number; ronda?: number; phase?: string; card?: { n: number } };
  return [paso, parte, ronda, phase, card?.n].join(":");
};

/**
 * The screen everybody looks at (FIL-107): the door with the code, the menu and the game. It never
 * answers for anyone; it only has buttons when whoever opened the room is not playing from a phone.
 */
export const SalaPantalla = ({ clave }: { clave: string }) => {
  const sala = useSala(clave, "pantalla");
  const [ocupado, setOcupado] = useState(false);
  const { foto } = sala;
  const [aviso, setAviso] = useAviso(foto);
  const mano = useMano();
  const girada = useForma();
  const forma = mano ? (girada === "tele" ? "acostado" : girada) : "tele";
  const enMano = mano ? "" : undefined;
  const escena = useRef<HTMLDivElement>(null);
  const momento = foto ? `${foto.fase}:${pasoDe(foto.vista)}` : "";
  // On a phone the stage scrolls: each step starts at its top.
  useEffect(() => {
    if (escena.current) escena.current.scrollTop = 0;
  }, [momento]);
  // Nobody touches this screen while the room plays: it must not go to sleep.
  useDespierta(foto?.yo === "pantalla");

  const manda = async (orden: Orden) => {
    if (ocupado) return;
    setOcupado(true);
    const respuesta = await sala.mandar(orden);
    setOcupado(false);
    setAviso(respuesta.ok ? null : respuesta.error);
  };

  const marco = (contenido: React.ReactNode) => (
    <div className="jg jg-sala sl cr" data-forma={forma} data-mano={enMano} data-sala="pantalla">
      <div className="sl-escena">{contenido}</div>
    </div>
  );

  if (sala.error) {
    return marco(
      <div className="sl-centro">
        <h1 className="jg-sf">{sala.error}</h1>
        <Link href="/extras" className="cr-bt">
          Volver a Extras
        </Link>
      </div>,
    );
  }
  if (!foto) return marco(null);
  if (foto.yo !== "pantalla") {
    return marco(
      <div className="sl-centro">
        <h1 className="jg-sf">Esta pantalla es de quien abrió la sala</h1>
        <p>Para jugar, entra con tu teléfono.</p>
        <Link href={`/sala/${foto.clave}`} className="cr-bt">
          Entrar a jugar
        </Link>
      </div>,
    );
  }

  const vista = foto.vista as VistaBase | null;
  const enPantalla = foto.manda === "pantalla";
  const piezas = piezasDe(foto.juego?.id);
  const presentes = foto.butacas.filter((cada) => !cada.fuera);

  return (
    <div
      className="jg jg-sala sl cr"
      data-forma={forma}
      data-mano={enMano}
      data-sala="pantalla"
      data-fase={foto.fase}
      data-fin={foto.fase === "juego" && vista?.fin ? "" : undefined}
      // A game brings its own light; the door and the menu keep the room's.
      style={foto.fase === "juego" && piezas ? ({ "--cr-t": piezas.tinte } as CSSProperties) : undefined}
    >
      <Elenco critters={foto.butacas.map((cada) => cada.critter)} />
      <div className="sl-escena" ref={escena}>
        {foto.fase === "sala" ? (
          <Puerta
            foto={foto}
            sacar={(butaca) => void manda({ t: "saca", butaca })}
            empezar={
              enPantalla ? (
                <button type="button" className="cr-bt" data-brillo={presentes.length < foto.minimo ? undefined : ""} disabled={ocupado || presentes.length < foto.minimo} onClick={() => void manda({ t: "listos" })}>
                  {presentes.length < foto.minimo ? `Se juega desde ${numero(foto.minimo)}` : "Ya estamos todos"}
                </button>
              ) : null
            }
          />
        ) : null}
        {foto.fase === "menu" ? <Menu foto={foto} elegir={enPantalla ? (id) => void manda({ t: "juego", id }) : undefined} /> : null}
        {foto.fase === "juego" && piezas && vista ? <piezas.Pantalla vista={vista} butacas={foto.butacas} ahora={sala.ahora} /> : null}

        {foto.fase !== "sala" ? (
          <div className="sl-esquina">
            <span className="sl-clavecita">
              {typeof window === "undefined" ? "" : window.location.host}/sala<b>{foto.clave}</b>
            </span>
            <Link href="/extras" className="cr-disco" aria-label="Salir de la sala">
              <Ic name="x" size={22} />
            </Link>
          </div>
        ) : (
          <div className="sl-esquina">
            <Link href="/extras" className="cr-disco" aria-label="Salir de la sala">
              <Ic name="x" size={22} />
            </Link>
          </div>
        )}

        {aviso ? (
          <p className="sl-aviso" role="alert">
            {aviso}
          </p>
        ) : sala.sinRed ? (
          <p className="sl-aviso" role="status">
            Sin conexión. Reintentando…
          </p>
        ) : null}

        {enPantalla ? (
          <div className="sl-mando">
            {foto.fase === "juego" && vista?.fin ? (
              <>
                <button type="button" className="cr-bt" data-tono="claro" disabled={ocupado} onClick={() => void manda({ t: "menu" })}>
                  Cambiar de juego
                </button>
                <button type="button" className="cr-bt" disabled={ocupado} onClick={() => void manda({ t: "otra" })}>
                  Otra partida
                </button>
              </>
            ) : null}
            {foto.fase === "juego" && !vista?.fin && vista?.sigue ? (
              <button type="button" className="cr-bt" disabled={ocupado} onClick={() => void manda({ t: "sigue", version: foto.version })}>
                {vista.sigue}
                <Ic name="sig" size={24} />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {foto.fase === "juego" && vista?.reloj && !vista.fin ? <BarraReloj reloj={vista.reloj} ahora={sala.ahora} /> : null}
    </div>
  );
};

const Puerta = ({ foto, sacar, empezar }: { foto: Foto; sacar: (butaca: string) => void; empezar: ReactNode }) => {
  const origen = typeof window === "undefined" ? "" : window.location.origin;
  const sitio = origen.replace(/^https?:\/\//, "");
  const presentes = foto.butacas.filter((cada) => !cada.fuera);
  const lugares = Math.min(foto.maximo, Math.max(4, presentes.length + 1));
  const jefe = butacaDe(foto.butacas, foto.manda);
  return (
    <>
      <main className="sl-entren">
        <div className="cr-entra">
          <h1 className="jg-sf">Entren con su teléfono</h1>
          <p>Escaneen el código. No hace falta tener cuenta.</p>
          <p className="sl-clave">
            O entren a <b>{sitio}/sala</b> y escriban la clave
            <b className="jg-sf">{foto.clave}</b>
          </p>
          {jefe ? <p className="sl-clave">{jefe.nombre} empieza desde su teléfono cuando estén todos.</p> : null}
          {/* In the flow, under the code: wherever that text ends, the button never lands on it. */}
          {empezar ? <div className="sl-empezar">{empezar}</div> : null}
        </div>
        {origen ? <Qr texto={`${origen}/sala/${foto.clave}`} className="sl-qr" /> : null}
      </main>
      <ol className="sl-butacas" aria-label="Quién ya entró" data-muchos={lugares > 5 ? "" : undefined}>
        {Array.from({ length: lugares }, (_, index) => {
          const quien = presentes[index];
          if (!quien) {
            return (
              <li key={`libre-${index}`}>
                <span className="sl-tarjeta">Libre</span>
              </li>
            );
          }
          return (
            <li key={quien.id}>
              <span className="sl-sube">
                <Monstruito critter={quien.critter} seat={quien.seat} gesto="ok" busto />
              </span>
              <span className="sl-tarjeta cr-tarjeta" style={{ "--cr-c": tonoDe(quien.seat).hondo } as CSSProperties}>
                {quien.nombre}
              </span>
              <button type="button" className="sl-saca" aria-label={`Sacar a ${quien.nombre}`} onClick={() => sacar(quien.id)}>
                <Ic name="x" size={18} />
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
};

const Menu = ({ foto, elegir }: { foto: Foto; elegir?: (id: string) => void }) => {
  const jefe = butacaDe(foto.butacas, foto.manda);
  const somos = foto.butacas.filter((cada) => !cada.fuera).length;
  return (
    <main className="sl-menu cr-entra">
      <h1 className="jg-sf">{jefe ? `${jefe.nombre} está escogiendo` : "¿A qué jugamos?"}</h1>
      <ul>
        {foto.juegos.map((juego) => {
          const piezas = piezasDe(juego.id);
          const estilo = { "--cr-c": piezas?.tinte ?? "#39424c" } as CSSProperties;
          // Not enough people for this one: it stays in the menu, and says how many it takes.
          const faltan = somos < juego.minimo;
          const dentro = (
            <>
              <b className="jg-sf">{juego.nombre}</b>
              <span>{faltan ? `Se juega desde ${numero(juego.minimo)}.` : juego.linea}</span>
            </>
          );
          return (
            <li key={juego.id}>
              {elegir && !faltan ? (
                <button type="button" className="cr-tarjeta cr-toca" style={estilo} onClick={() => elegir(juego.id)}>
                  {dentro}
                </button>
              ) : (
                <div className="cr-tarjeta" style={estilo} data-faltan={faltan ? "" : undefined}>
                  {dentro}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
};
