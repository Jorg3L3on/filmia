"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { ElegirMonstruito } from "@/components/juegos/monstruitos/ElegirMonstruito";
import { Elenco, Monstruito, butaca as tonoDe } from "@/components/juegos/monstruitos/Monstruito";
import { BarraReloj, CifraReloj, Espera, butacaDe } from "@/components/juegos/sala/Piezas";
import { piezasDe } from "@/components/juegos/sala/juegos";
import { useSala } from "@/components/juegos/sala/useSala";
import "@/components/juegos/juegos.css";
import "@/components/juegos/cristal.css";
import "@/components/juegos/grupo/grupo.css";
import "@/components/juegos/sala/sala.css";
import type { Butaca, VistaBase } from "@/lib/juegos/sala/contrato";
import { NOMBRE_MAXIMO, numero, SALA_CRITTERS, type Foto, type Orden } from "@/lib/juegos/sala/core";

const NOMBRE_GUARDADO = "filmia:sala:nombre";

/** What is left of the screen once the keyboard is up, so a field and its button stay in view. */
const useTeclado = () => {
  const [medida, setMedida] = useState<{ alto: number; teclado: boolean } | null>(null);
  useEffect(() => {
    const vista = window.visualViewport;
    if (!vista) return;
    const mide = () => setMedida({ alto: vista.height, teclado: vista.height < window.innerHeight * 0.75 });
    mide();
    vista.addEventListener("resize", mide);
    return () => vista.removeEventListener("resize", mide);
  }, []);
  return medida;
};

/**
 * One person's phone in a game room (FIL-107): the door, the wait and the game. Nobody needs an
 * account; the seat stays with this browser, so a reload comes back to it.
 */
export const SalaTelefono = ({ clave }: { clave: string }) => {
  const sala = useSala(clave, "telefono");
  const teclado = useTeclado();
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [saliendo, setSaliendo] = useState(false);
  const { foto } = sala;

  const manda = async (orden: Orden) => {
    if (ocupado) return;
    setOcupado(true);
    const respuesta = await sala.mandar(orden);
    setOcupado(false);
    setAviso(respuesta.ok ? null : respuesta.error);
  };

  // A game brings its own light; the door and the menu keep the room's.
  const tinte = foto?.fase === "juego" ? piezasDe(foto.juego?.id)?.tinte : undefined;

  const marco = (cabeza: ReactNode, cuerpo: ReactNode, extra?: ReactNode) => (
    <div className="jg jg-sala sl cr" data-forma="tel" data-sala="telefono" data-fase={foto?.fase} style={tinte ? ({ "--cr-t": tinte } as CSSProperties) : undefined}>
      {foto ? <Elenco critters={foto.yo ? foto.butacas.map((cada) => cada.critter) : Array.from({ length: SALA_CRITTERS }, (_, index) => index)} /> : null}
      <div className="sl-tel" data-teclado={teclado?.teclado ? "" : undefined} style={teclado ? ({ "--alto": `${teclado.alto}px` } as CSSProperties) : undefined}>
        {cabeza}
        <div className="sl-cuerpo">
          {/* A new phase arrives: what it brings rises in a row. */}
          <div key={foto?.fase ?? "sin"} className="cr-paso cr-entra">
            {cuerpo}
          </div>
        </div>
        {extra}
      </div>
    </div>
  );

  if (sala.error) {
    return marco(
      <header className="sl-cabeza cr-tarjeta" style={{ "--cr-c": "#39424c" } as CSSProperties}>
        <strong>Filmia</strong>
      </header>,
      <div className="sl-espera">
        <h2 className="jg-sf">{sala.error}</h2>
        <Link href="/sala" className="cr-bt cr-ancho">
          Escribir otra clave
        </Link>
      </div>,
    );
  }
  if (!foto) return marco(null, null);

  const yo = butacaDe(foto.butacas, foto.yo);
  if (!yo) return <Entrada foto={foto} entrar={sala.entrar} marco={marco} />;

  const tono = tonoDe(yo.seat);
  const vista = foto.fase === "juego" ? (foto.vista as VistaBase | null) : null;
  const piezas = piezasDe(foto.juego?.id);
  const presentes = foto.butacas.filter((cada) => !cada.fuera);
  const jefe = butacaDe(foto.butacas, foto.manda);
  // A game may say people are still answering even while the organizer can move on (`contesta`).
  const contesta = vista?.reloj != null && !vista.fin && (vista.contesta ?? !vista.sigue);

  const cabeza = (
    <header className="sl-cabeza cr-tarjeta" style={{ "--cr-c": tono.hondo } as CSSProperties}>
      <Monstruito critter={yo.critter} seat={yo.seat} gesto={foto.fase === "juego" ? "n" : "ok"} busto />
      <strong>{yo.nombre}</strong>
      {contesta && vista?.reloj ? <CifraReloj reloj={vista.reloj} ahora={sala.ahora} /> : <span className="jg-num">{foto.mando ? "Organizas" : ""}</span>}
      <button
        type="button"
        className="sl-fuera"
        onClick={() => {
          if (!saliendo) return setSaliendo(true);
          setSaliendo(false);
          void sala.salir();
        }}
        onBlur={() => setSaliendo(false)}
      >
        {saliendo ? "¿Salir de la sala?" : "Salir"}
      </button>
    </header>
  );

  const error = aviso ? (
    <p className="sl-error" role="alert">
      {aviso}
    </p>
  ) : sala.sinRed ? (
    <p className="sl-error" role="status">
      Sin conexión. Reintentando…
    </p>
  ) : null;

  let cuerpo: ReactNode;
  if (foto.fase === "sala") {
    const faltan = presentes.length < foto.minimo;
    cuerpo = (
      <>
        <Espera
          yo={yo}
          gesto="ok"
          titulo="Ya estás dentro"
          texto={
            foto.mando
              ? faltan
                ? `Faltan personas: se juega desde ${numero(foto.minimo)}.`
                : `Son ${presentes.length}. Empieza cuando quieras; los demás pueden entrar después.`
              : jefe
                ? `Mira la pantalla. ${jefe.nombre} empieza cuando estén todos.`
                : "Mira la pantalla. Ahí empiezan cuando estén todos."
          }
        />
        {error}
        {foto.mando && !faltan ? (
          <button type="button" className="cr-bt cr-ancho" data-brillo="" disabled={ocupado} onClick={() => void manda({ t: "listos" })}>
            Ya estamos todos
          </button>
        ) : null}
      </>
    );
  } else if (foto.fase === "menu") {
    cuerpo = foto.mando ? (
      <>
        <h2 className="jg-sf">¿A qué jugamos?</h2>
        <div className="sl-juegos">
          {foto.juegos.map((juego) => {
            const suyas = piezasDe(juego.id);
            const faltan = presentes.length < juego.minimo;
            return (
              <button key={juego.id} type="button" className="cr-tarjeta cr-toca" disabled={ocupado || faltan} style={{ "--cr-c": suyas?.tinte ?? "#39424c" } as CSSProperties} onClick={() => void manda({ t: "juego", id: juego.id })}>
                <b className="jg-sf">{juego.nombre}</b>
                <span>{faltan ? `Se juega desde ${numero(juego.minimo)}.` : juego.linea}</span>
              </button>
            );
          })}
        </div>
        {error}
      </>
    ) : (
      <Espera yo={yo} gesto="ok" titulo="Ya casi" texto={jefe ? `Mira la pantalla. ${jefe.nombre} escoge el juego.` : "Mira la pantalla. Ahí escogen el juego."} />
    );
  } else if (piezas && vista) {
    cuerpo = (
      <>
        <piezas.Telefono vista={vista} yo={yo} butacas={foto.butacas} ahora={sala.ahora} enviar={sala.jugar} />
        {error}
        {foto.mando && vista.fin ? (
          <div className="sl-pie">
            <button type="button" className="cr-bt cr-ancho" disabled={ocupado} onClick={() => void manda({ t: "otra" })}>
              Otra partida
            </button>
            <button type="button" className="cr-bt cr-ancho" data-tono="claro" disabled={ocupado} onClick={() => void manda({ t: "menu" })}>
              Cambiar de juego
            </button>
          </div>
        ) : null}
        {foto.mando && !vista.fin && vista.sigue ? (
          <button type="button" className="cr-bt cr-ancho" disabled={ocupado} onClick={() => void manda({ t: "sigue", version: foto.version })}>
            {vista.sigue}
          </button>
        ) : null}
      </>
    );
  } else {
    cuerpo = <Espera yo={yo} titulo="Un momento" texto="Mira la pantalla." />;
  }

  return marco(cabeza, cuerpo, contesta && vista?.reloj ? <BarraReloj reloj={vista.reloj} ahora={sala.ahora} /> : null);
};

const guardado = () => {
  try {
    return window.localStorage.getItem(NOMBRE_GUARDADO) ?? "";
  } catch {
    return "";
  }
};

/** The door: a name, a monstruito and «Entrar». */
const Entrada = ({ foto, entrar, marco }: { foto: Foto; entrar: (nombre: string, critter: number) => Promise<{ ok: true } | { ok: false; error: string }>; marco: (cabeza: ReactNode, cuerpo: ReactNode) => ReactNode }) => {
  const [nombre, setNombre] = useState(guardado);
  const [pedido, setPedido] = useState<number | null>(null);
  const [eligiendo, setEligiendo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const tomados = new Map(foto.butacas.map((cada: Butaca) => [cada.critter, cada.nombre]));
  const lugares = new Set(foto.butacas.map((cada) => cada.seat));
  const seat = Array.from({ length: foto.maximo }, (_, index) => index).find((index) => !lugares.has(index));
  const libre = Array.from({ length: SALA_CRITTERS }, (_, index) => index).find((index) => !tomados.has(index)) ?? 0;
  const critter = pedido != null && !tomados.has(pedido) ? pedido : libre;
  const tono = tonoDe(seat ?? 8);

  const cabeza = (
    <header className="sl-cabeza cr-tarjeta" style={{ "--cr-c": tono.hondo } as CSSProperties}>
      <Monstruito critter={critter} seat={seat ?? 8} busto />
      <strong>Filmia</strong>
      <span className="jg-num">
        Sala <b>{foto.clave}</b>
      </span>
    </header>
  );

  if (seat == null) {
    return marco(
      cabeza,
      <div className="sl-espera">
        <h2 className="jg-sf">La sala está llena</h2>
        <p>Caben {foto.maximo}. Pide que abran otra o espera a que alguien salga.</p>
      </div>,
    );
  }

  const envia = async (evento: FormEvent) => {
    evento.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    const respuesta = await entrar(nombre, critter);
    setOcupado(false);
    if (!respuesta.ok) return setAviso(respuesta.error);
    try {
      window.localStorage.setItem(NOMBRE_GUARDADO, nombre.trim());
    } catch {
      // Private mode: nothing to remember.
    }
  };

  return marco(
    cabeza,
    <form onSubmit={envia} className="cr-entra" style={{ display: "contents" }}>
      <h2 className="jg-sf">¿Cómo te llamas?</h2>
      <input
        className="sl-ta cr-campo"
        aria-label="Tu nombre"
        // Ready to type for whoever comes for the first time; a name this phone remembers only needs «Entrar».
        autoFocus={nombre.length === 0}
        value={nombre}
        maxLength={NOMBRE_MAXIMO}
        autoComplete="given-name"
        autoCapitalize="words"
        enterKeyHint="go"
        style={{ fontWeight: 600 }}
        onChange={(evento) => {
          setNombre(evento.target.value.slice(0, NOMBRE_MAXIMO));
          setAviso(null);
        }}
      />
      {aviso ? (
        <p className="sl-error" role="alert">
          {aviso}
        </p>
      ) : foto.fase === "juego" ? (
        <p className="sl-sobra">Ya empezaron: entras en la siguiente partida.</p>
      ) : null}
      <div className="sl-puerta">
        <Monstruito key={critter} critter={critter} seat={seat} busto className="sl-golpe" />
        <button type="button" className="sl-liga sl-sobra" onClick={() => setEligiendo(true)}>
          Cambiar de personaje
        </button>
      </div>
      <button type="submit" className="cr-bt cr-ancho" disabled={ocupado || nombre.trim().length === 0}>
        Entrar
      </button>
      {eligiendo ? (
        <ElegirMonstruito
          name={nombre.trim() || "Tu personaje"}
          seat={seat}
          value={critter}
          taken={tomados}
          onPick={(elegido) => {
            setPedido(elegido);
            setEligiendo(false);
          }}
          onClose={() => setEligiendo(false)}
        />
      ) : null}
    </form>,
  );
};
