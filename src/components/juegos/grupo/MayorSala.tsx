"use client";

import { useEffect, useState, type ReactNode } from "react";
import { GrupoTable } from "@/components/juegos/grupo/GrupoTable";
import { Cartel, lugarDe } from "@/components/juegos/grupo/GrupoTurno";
import { useForma, useMano } from "@/components/juegos/grupo/forma";
import { Ic } from "@/components/juegos/piezas/Ic";
import { FinalPantalla, FinalTelefono } from "@/components/juegos/sala/Final";
import { useAviso } from "@/components/juegos/sala/useSala";
import { Espera, butacaDe, puntos } from "@/components/juegos/sala/Piezas";
import "@/components/juegos/grupo/grupo.css";
import "@/components/juegos/grupo/mayor-sala.css";
import {
  currentCategory,
  currentPair,
  duelRivals,
  GRUPO_CATEGORIES,
  GRUPO_DUEL_POINTS,
  isFinal,
  isGolden,
  multiplierOf,
  nextPlayer,
  nextWorth,
  rebounds,
  type GrupoState,
} from "@/lib/juegos/grupo/core";
import { preguntaCorta, tentacion } from "@/lib/juegos/grupo/mesa";
import type { Accion, Vista } from "@/lib/juegos/grupo/sala";
import type { PropsPantalla, PropsTelefono } from "@/lib/juegos/sala/contrato";

/**
 * Mayor o menor in a game room (FIL-124). The shared screen is the group game's own table, only to
 * look at; whoever has the turn answers, decides and spends their wildcards on their phone, and the
 * other phones tell who plays and how it went.
 */

type Mesa = Extract<Vista, { paso: "mesa" }>;

const nada = () => {};

/** The screen everybody looks at: the table, without a single button. */
export const MayorPantalla = ({ vista, butacas, ahora }: PropsPantalla<Vista>) => {
  const mano = useMano();
  const forma = useForma();
  if (vista.paso === "final") return <FinalPantalla tabla={vista.tabla} butacas={butacas} />;
  // The question's clock started on the server: the table's own clock picks it up where it is.
  const corrido = vista.estado.phase === "ask" && vista.tiempo ? Math.max(0, vista.tiempo.total - (vista.tiempo.hasta - ahora())) : 0;
  return (
    <div className="ms-mesa sl-propio">
      <GrupoTable state={vista.estado} dispatch={nada} forma={mano ? (forma === "tele" ? "acostado" : forma) : "tele"} sala={{ corrido }} />
    </div>
  );
};

/** Whether a moment of the server's clock is here: until then a phone keeps what the shared screen is still telling. */
const useLlego = (momento: number | null, ahora: () => number) => {
  const [visto, setVisto] = useState<number | null>(null);
  useEffect(() => {
    if (momento == null) return;
    const timer = window.setTimeout(() => setVisto(momento), Math.max(0, momento - ahora()));
    return () => window.clearTimeout(timer);
  }, [momento, ahora]);
  return momento == null || visto === momento;
};

export const MayorTelefono = (props: PropsTelefono<Vista, Accion>) => {
  const { vista, yo, butacas } = props;
  if (!vista.juega) {
    if (vista.paso === "final") return <Espera yo={yo} titulo="Se acabó" texto="Mira la pantalla. Entras en la que sigue." />;
    return <Espera yo={yo} titulo="Entras en la siguiente" texto="Esta partida ya había empezado. Mira la pantalla." />;
  }
  if (vista.paso === "final") return <FinalTelefono tabla={vista.tabla} yo={butacaDe(butacas, yo.id) ?? yo} />;
  return <Jugada {...props} vista={vista} />;
};

const dicho = (g: GrupoState) => {
  const category = GRUPO_CATEGORIES[currentCategory(g)];
  return g.last?.guess ? (g.last.guess === "higher" ? category.higher : category.lower).toLowerCase() : "";
};

const Jugada = ({ vista, yo, ahora, enviar }: PropsTelefono<Vista, Accion> & { vista: Mesa }): ReactNode => {
  const g = vista.estado;
  const aterrizo = useLlego(g.phase === "reveal" ? vista.revela : null, ahora);
  const [aviso, setAviso] = useAviso(vista);
  const [ocupado, setOcupado] = useState(false);
  /** «Reto»: choosing the rival, for this step only. */
  const [retoEn, setRetoEn] = useState<number | null>(null);

  const manda = async (accion: { t: "empieza" | "cambio" | "sigo" | "planto" | "sigue" } | { t: "responde"; guess: "higher" | "lower" } | { t: "reto"; rival: string }) => {
    if (ocupado) return;
    setOcupado(true);
    const respuesta = await enviar({ ...accion, n: vista.n });
    setOcupado(false);
    setAviso(respuesta.ok ? null : respuesta.error);
  };

  const player = g.players[g.turn];
  const pair = currentPair(g);
  if (!player) return <Espera yo={yo} titulo="Un momento" texto="Mira la pantalla." />;

  const mio = vista.turno === yo.id;
  const categoryId = currentCategory(g);
  const category = GRUPO_CATEGORIES[categoryId];
  const final = isFinal(g);
  const last = g.last;
  // Until the number lands on the shared screen, a phone counts with the points from before.
  const antes = g.phase === "reveal" && !aterrizo && g.undo ? g.undo.players : g.players;
  const mios = antes.find((each) => each.id === yo.id)?.points ?? 0;
  const llevo = `Llevas ${puntos(mios)}`;

  const error = aviso ? (
    <p className="sl-error" role="alert">
      {aviso}
    </p>
  ) : null;

  const paso = (clave: string, dentro: ReactNode) => (
    <div key={`${clave}:${vista.n}`} className="cr-paso cr-entra">
      {dentro}
      {error}
    </div>
  );

  if (g.phase === "intro") {
    const sobre = final ? "Función final · todo vale doble" : `Categoría ${g.categoryIndex + 1} de ${g.categories.length}`;
    return paso(
      "categoria",
      mio ? (
        <Espera yo={yo} gesto="ok" lugar={sobre} titulo={category.label} texto={`${category.ask} Empiezas tú.`}>
          <button type="button" className="cr-bt cr-ancho ms-boton" data-brillo="" disabled={ocupado} onClick={() => void manda({ t: "empieza" })}>
            Empezar
          </button>
        </Espera>
      ) : (
        <Espera yo={yo} lugar={sobre} titulo={category.label} texto={`Empieza ${player.name}. Mira la pantalla.`} />
      ),
    );
  }

  if (g.phase === "turn") {
    const rebote = g.steal > 0;
    return paso(
      "turno",
      mio ? (
        <Espera
          yo={yo}
          gesto="ok"
          lugar={rebote ? `${puntos(g.steal)} en juego` : llevo}
          titulo={rebote ? "¡Rebote para ti!" : "Te toca"}
          texto={rebote ? "Una sola respuesta: si aciertas te lo llevas, si fallas se quema." : lugarDe(g)}
        >
          <button type="button" className="cr-bt cr-ancho ms-boton" data-brillo="" disabled={ocupado} onClick={() => void manda({ t: "empieza" })}>
            {rebote ? "Responder" : "Empezar"}
          </button>
        </Espera>
      ) : (
        <Espera yo={yo} lugar={llevo} titulo={rebote ? `Rebote para ${player.name}` : `Le toca a ${player.name}`} texto="Mira la pantalla." />
      ),
    );
  }

  if (g.phase === "ask" && pair) {
    const rebote = g.steal > 0;
    const rival = g.players.find((each) => each.id === g.duel);
    if (!mio) {
      const meReta = g.duel === yo.id;
      return paso(
        "mira",
        <Espera
          yo={yo}
          gesto={meReta ? "no" : "n"}
          lugar={llevo}
          titulo={meReta ? `${player.name} te retó` : rebote ? `Rebote para ${player.name}` : `Juega ${player.name}`}
          texto={meReta ? `Por ${GRUPO_DUEL_POINTS} puntos: si acierta te los quita, si falla te los da. Mira la pantalla.` : "Mira la pantalla."}
        />,
      );
    }

    const rivales = duelRivals(g);
    if (retoEn === vista.n && rivales.length > 0) {
      return paso(
        "reto",
        <>
          <h2 className="jg-sf">¿A quién retas?</h2>
          <p>
            Si aciertas, le quitas {GRUPO_DUEL_POINTS} puntos. Si fallas, te los quita.
          </p>
          <div className="ms-rivales">
            {rivales.map((cada) => (
              <button key={cada.id} type="button" className="cr-bt cr-ancho" data-tono="claro" disabled={ocupado} onClick={() => void manda({ t: "reto", rival: cada.id })}>
                <span>{cada.name}</span>
                <b className="jg-num">{g.players.find((each) => each.id === cada.id)?.points ?? 0}</b>
              </button>
            ))}
          </div>
          <button type="button" className="cr-bt cr-ancho" disabled={ocupado} onClick={() => setRetoEn(null)}>
            Mejor no
          </button>
        </>,
      );
    }

    const vale = nextWorth(g);
    const sellos = [final ? "Función final: vale doble" : "", isGolden(g) ? "Película dorada: vale doble" : "", rival ? `Reto contra ${rival.name}, por ${GRUPO_DUEL_POINTS}` : ""].filter(Boolean);
    return paso(
      // Another film after a «Cambio» arrives as new.
      `pregunta:${pair[1].id}`,
      <>
        <div className="ms-par">
          <figure>
            <Cartel film={pair[0]} sizes="45vw" priority />
            <figcaption>
              <b>{pair[0].name}</b>
              <span className="jg-sf jg-num">{category.format(pair[0].value)}</span>
            </figcaption>
          </figure>
          <figure>
            <Cartel film={pair[1]} sizes="45vw" priority />
            <figcaption>
              <b>{pair[1].name}</b>
              <span className="jg-sf jg-num">?</span>
            </figcaption>
          </figure>
        </div>
        <h2 className="jg-sf ms-pregunta">{preguntaCorta(categoryId, pair[0].name)}</h2>
        <div className="ms-responde">
          <button type="button" className="cr-bt" data-tono="blanco" disabled={ocupado} onClick={() => void manda({ t: "responde", guess: "higher" })}>
            <Ic name="mas" size={26} />
            {category.higher}
          </button>
          <button type="button" className="cr-bt" data-tono="blanco" disabled={ocupado} onClick={() => void manda({ t: "responde", guess: "lower" })}>
            <Ic name="menos" size={26} />
            {category.lower}
          </button>
        </div>
        <p className="ms-apuesta">
          {rebote ? (
            <>
              Rebote: vale <b>+{g.steal}</b>. Si fallas, se quema.
            </>
          ) : (
            <>
              Vale <b>+{vale}</b>
              {g.turnPoints > 0 ? ` · llevas ${g.turnPoints} en el bote` : ""}
            </>
          )}
        </p>
        {sellos.length > 0 ? <p className="ms-sellos">{sellos.join(" · ")}</p> : null}
        {rebote ? null : (
          <div className="ms-comodines">
            <button type="button" className="cr-bt" data-tono="claro" disabled={ocupado || !vista.cambio} onClick={() => void manda({ t: "cambio" })}>
              <Ic name="cambio" size={20} />
              {player.swapped ? "Cambio usado" : "Cambio"}
            </button>
            {g.players.length > 1 ? (
              <button type="button" className="cr-bt" data-tono="claro" disabled={ocupado || rivales.length === 0} onClick={() => setRetoEn(vista.n)}>
                <Ic name="reto" size={20} />
                {g.duel ? "Reto en juego" : player.dueled ? "Reto usado" : "Reto"}
              </button>
            ) : null}
          </div>
        )}
      </>,
    );
  }

  if (g.phase === "reveal" && last) {
    const loDijo = last.timedOut ? "Se acabó el tiempo" : mio ? `Dijiste «${dicho(g)}»` : `${player.name} dijo «${dicho(g)}»`;
    if (!aterrizo) return paso("cae", <Espera yo={yo} titulo={loDijo} texto="Mira la pantalla." />);

    const meReto = last.duel === yo.id;
    /** A lost «Reto» only takes the points this person had. */
    const quitados = Math.min(GRUPO_DUEL_POINTS, g.undo?.players.find((each) => each.id === yo.id)?.points ?? GRUPO_DUEL_POINTS);
    const perdido = last.ok ? 0 : last.steal ? g.steal : last.turnPoints;
    const sigue = nextPlayer(g);
    const rebota = perdido > 0 && !last.steal && rebounds(g);

    if (mio) {
      if (vista.decide) {
        const mas = (last.streak + 1) * multiplierOf(g, 1);
        return paso(
          "decide",
          <Espera yo={yo} gesto="ok" lugar={`${g.turnPoints} en el bote`} titulo="¡Bien!" texto={`${tentacion(g)}.`}>
            <div className="ms-decide">
              <button type="button" className="cr-bt" disabled={ocupado} onClick={() => void manda({ t: "planto" })}>
                Me planto
                <small>Guardas {g.turnPoints}</small>
              </button>
              <button type="button" className="cr-bt" data-tono="blanco" disabled={ocupado} onClick={() => void manda({ t: "sigo" })}>
                Sigo
                <small>
                  Arriesgas {g.turnPoints} por +{mas}
                </small>
              </button>
            </div>
          </Espera>,
        );
      }
      const seguir = (
        <button type="button" className="cr-bt cr-ancho ms-boton" data-tono="claro" disabled={ocupado} onClick={() => void manda({ t: "sigue" })}>
          Seguir
        </button>
      );
      if (last.ok)
        return paso(
          "acierto",
          <Espera yo={yo} gesto="ok" cifra={last.steal} titulo={last.steal ? `+${last.worth}` : "¡Bien!"} texto={last.steal ? "Te llevaste el rebote. Ahora juega tu turno." : `Tu bote de ${g.turnPoints} se guarda: viene la función final.`}>
            {seguir}
          </Espera>,
        );
      return paso(
        "fallo",
        <Espera
          yo={yo}
          gesto="no"
          lugar={llevo}
          titulo={last.timedOut ? "Se acabó el tiempo" : "No era"}
          texto={
            last.steal
              ? "El bote se quemó. Ahora juega tu turno."
              : perdido > 0
                ? `Se ${perdido === 1 ? "cae" : "caen"} ${perdido}.${rebota && sigue ? ` Rebote para ${sigue.name}.` : ""}`
                : "Pasa el turno."
          }
        >
          {seguir}
        </Espera>,
      );
    }

    // Somebody else's answer: what it does to this person comes first.
    if (meReto)
      return paso(
        "reto-dicho",
        <Espera
          yo={yo}
          gesto={last.ok ? "no" : "ok"}
          lugar={llevo}
          titulo={last.ok ? `${player.name} ganó el reto` : `${player.name} perdió el reto`}
          texto={last.ok ? (quitados > 0 ? `Te quitó ${puntos(quitados)}.` : "No tenías puntos que darle.") : `+${GRUPO_DUEL_POINTS} para ti.${rebota && sigue?.id === yo.id ? " Y su bote te cae de rebote." : ""}`}
        />,
      );
    if (rebota && sigue?.id === yo.id) return paso("rebote", <Espera yo={yo} gesto="ok" lugar={llevo} titulo="¡Rebote para ti!" texto={`${player.name} falló y soltó ${puntos(perdido)}.`} />);
    return paso(
      "visto",
      <Espera
        yo={yo}
        lugar={llevo}
        titulo={last.ok ? `${player.name} acertó` : last.timedOut ? `${player.name} no respondió` : `${player.name} falló`}
        texto={
          last.ok
            ? vista.decide
              ? `Tiene ${g.turnPoints} en el bote: decide si se planta o sigue.`
              : last.steal
                ? `Se llevó ${last.worth} de rebote.`
                : "Mira la pantalla."
            : rebota && sigue
              ? `Soltó ${puntos(perdido)}: rebote para ${sigue.name}.`
              : last.steal
                ? "El bote se quemó."
                : "Mira la pantalla."
        }
      />,
    );
  }

  return paso("espera", <Espera yo={yo} titulo="Un momento" texto="Mira la pantalla." />);
};
