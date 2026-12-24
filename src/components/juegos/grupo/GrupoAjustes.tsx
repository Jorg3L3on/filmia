"use client";

import Link from "next/link";
import { useState, type Dispatch } from "react";
import { Cara, EQUIPO } from "@/components/juegos/grupo/GrupoMarcador";
import { GrupoReglas } from "@/components/juegos/grupo/GrupoReglas";
import { ElegirMonstruito, useHoja } from "@/components/juegos/monstruitos/ElegirMonstruito";
import { Ic } from "@/components/juegos/piezas/Ic";
import { Opciones } from "@/components/juegos/piezas/Piezas";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import {
  critterOf,
  GRUPO_ADJUST,
  GRUPO_MAX_PLAYERS,
  GRUPO_NAME_MAX,
  GRUPO_TEAM_NAMES,
  GRUPO_TIMER_OPTIONS,
  hasExtras,
  seatOf,
  teamMembers,
  type GrupoAction,
  type GrupoState,
} from "@/lib/juegos/grupo/core";

export const TIEMPOS = GRUPO_TIMER_OPTIONS.map((seconds) => ({ value: String(seconds), label: seconds === 0 ? "Sin" : `${seconds} s`, aria: seconds === 0 ? "Sin tiempo" : `${seconds} segundos` }));

/** The gear: everything the host may need in the middle of a partida. */
export const GrupoAjustes = ({ state, dispatch, onClose }: { state: GrupoState; dispatch: Dispatch<GrupoAction>; onClose: () => void }) => {
  const [confirming, setConfirming] = useState<"restart" | "finish" | null>(null);
  const [joining, setJoining] = useState(false);
  const [draft, setDraft] = useState("");
  const [choosing, setChoosing] = useState<string | null>(null);
  const [rules, setRules] = useState(false);
  const panel = useHoja(onClose);
  const canUndo = state.phase === "reveal" && state.undo != null;
  const playing = state.phase !== "end";
  const act = (action: GrupoAction) => {
    dispatch(action);
    onClose();
  };
  const chosen = state.players.find((player) => player.id === choosing);

  return (
    <div className="jg-hoja-capa" data-grupo="engrane">
      <button type="button" className="jg-hoja-cierra" aria-label="Cerrar ajustes" tabIndex={-1} onClick={onClose} />
      <section ref={panel} role="dialog" aria-modal="true" aria-labelledby="jg-ajustes" tabIndex={-1} className="jg-hoja jg-ajustes" data-hoja="">
        <header>
          <h2 id="jg-ajustes" className="jg-sf">
            La partida
          </h2>
          <button type="button" className="jg-vidrio jg-redondo jg-press" aria-label="Cerrar ajustes" onClick={onClose}>
            <Ic name="x" />
          </button>
        </header>

        <div className="jg-ajustes-cuerpo">
          {playing ? (
            <div className="jg-ajustes-acciones">
              <button type="button" className="jg-press" disabled={!canUndo} onClick={() => act({ type: "undo" })}>
                <Ic name="deshacer" size={22} />
                Deshacer
                <small>{canUndo ? "La última respuesta" : "Nada por deshacer"}</small>
              </button>
              <button type="button" className="jg-press" onClick={() => act({ type: "skip-category" })}>
                <Ic name="salta" size={22} />
                Otra categoría
                <small>El turno se queda</small>
              </button>
            </div>
          ) : null}

          <ul className="jg-ajustes-gente" aria-label="Quién juega">
            {state.players.map((player, index) => {
              const on = index === state.turn && playing;
              const team = player.team;
              const points = team ? (state.teams.find((each) => each.id === team)?.points ?? 0) : player.points;
              const owner = team ? `al equipo ${GRUPO_TEAM_NAMES[team]}` : `a ${player.name}`;
              return (
                <li key={player.id} data-grupo="ajuste-jugador">
                  <button type="button" className="jg-press jg-ajustes-cara" aria-label={`Cambiar el monstruito de ${player.name}`} onClick={() => setChoosing(player.id)}>
                    <Cara state={state} index={index} />
                  </button>
                  <button
                    type="button"
                    className="jg-press jg-ajustes-nombre"
                    disabled={on || state.phase === "reveal" || !playing}
                    aria-label={on ? `${player.name}, su turno` : `Darle el turno a ${player.name}`}
                    onClick={() => act({ type: "give-turn", playerId: player.id })}
                  >
                    <b>{player.name}</b>
                    <span style={team ? { color: EQUIPO[team].color } : undefined}>
                      {team ? `${GRUPO_TEAM_NAMES[team]}${on ? " · " : ""}` : ""}
                      {on ? "Su turno" : !team && playing && state.phase !== "reveal" ? "Darle el turno" : ""}
                    </span>
                  </button>
                  <button type="button" className="jg-press jg-ajustes-mas" aria-label={`Quitarle ${GRUPO_ADJUST} puntos ${owner}`} onClick={() => dispatch({ type: "adjust", playerId: player.id, delta: -GRUPO_ADJUST })}>
                    <Ic name="minus" size={18} />
                  </button>
                  <b className="jg-sf jg-num jg-ajustes-puntos">{points}</b>
                  <button type="button" className="jg-press jg-ajustes-mas" aria-label={`Darle ${GRUPO_ADJUST} puntos ${owner}`} onClick={() => dispatch({ type: "adjust", playerId: player.id, delta: GRUPO_ADJUST })}>
                    <Ic name="plus" size={18} />
                  </button>
                  <button
                    type="button"
                    className="jg-press jg-ajustes-quitar"
                    aria-label={`Sacar a ${player.name} de la partida`}
                    disabled={state.players.length <= 1 || state.phase === "reveal" || (team != null && teamMembers(state, team).length <= 1)}
                    onClick={() => dispatch({ type: "remove-player", playerId: player.id })}
                  >
                    <Ic name="x" size={18} />
                  </button>
                </li>
              );
            })}
          </ul>

          {state.players.length < GRUPO_MAX_PLAYERS && playing ? (
            joining ? (
              <form
                className="jg-campo"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!draft.trim()) return;
                  dispatch({ type: "add-player", name: draft });
                  setDraft("");
                  setJoining(false);
                }}
              >
                <label htmlFor="grupo-gear-nombre" className="sr-only">
                  Nombre de quien se suma
                </label>
                <input id="grupo-gear-nombre" autoFocus value={draft} maxLength={GRUPO_NAME_MAX} onChange={(event) => setDraft(event.target.value)} placeholder="Nombre" autoComplete="off" />
                <button type="submit" className="jg-cristal jg-redondo jg-press" aria-label="Agregar" disabled={!draft.trim()}>
                  <Ic name="plus" size={24} />
                </button>
              </form>
            ) : (
              <button type="button" className="jg-vidrio jg-press jg-ancho" onClick={() => setJoining(true)}>
                <Ic name="plus" size={18} />
                Alguien más se suma
              </button>
            )
          ) : null}

          <div className="jg-fila">
            <span>Tiempo</span>
            <Opciones label="Tiempo por jugada" value={String(state.timer)} options={TIEMPOS} onChange={(value) => dispatch({ type: "timer", seconds: Number(value) })} />
          </div>
          <label className="jg-fila">
            Sonido
            <input type="checkbox" role="switch" className="jg-interruptor" checked={state.sound} onChange={(event) => dispatch({ type: "sound", on: event.target.checked })} />
          </label>
          {hasExtras(state) ? (
            <button type="button" className="jg-vidrio jg-press jg-ancho" onClick={() => setRules(true)} data-grupo="ver-reglas">
              <Ic name="duda" size={18} />
              Cómo se juega
            </button>
          ) : null}
        </div>

        <footer>
          {confirming ? (
            <div role="alertdialog" aria-labelledby="grupo-confirm">
              <p id="grupo-confirm">{confirming === "restart" ? "¿Reiniciar? Los puntos vuelven a cero; el grupo se queda y no se repiten películas." : "¿Terminar ahora y ver el podio?"}</p>
              <div className="jg-par">
                <button type="button" className="jg-vidrio jg-press" onClick={() => setConfirming(null)}>
                  Cancelar
                </button>
                <button type="button" className="jg-cristal jg-press" onClick={() => act({ type: confirming })}>
                  {confirming === "restart" ? "Reiniciar" : "Terminar"}
                </button>
              </div>
            </div>
          ) : (
            <>
              {playing ? (
                <button type="button" className="jg-cristal jg-press jg-ancho" onClick={() => setConfirming("finish")}>
                  Terminar y ver el podio
                </button>
              ) : null}
              <div className="jg-ajustes-salidas">
                <button type="button" onClick={() => setConfirming("restart")}>
                  Reiniciar
                </button>
                <Link href={JUEGOS_PATH}>Salir</Link>
              </div>
              <p>Si sales, la partida se guarda en este aparato.</p>
            </>
          )}
        </footer>
      </section>
      {chosen ? (
        <ElegirMonstruito
          name={chosen.name}
          seat={seatOf(state.players, chosen)}
          value={critterOf(state.players, chosen)}
          taken={new Map(state.players.filter((each) => each.id !== chosen.id).map((each) => [critterOf(state.players, each), each.name]))}
          onPick={(critter) => dispatch({ type: "set-critter", playerId: chosen.id, critter })}
          onClose={() => setChoosing(null)}
        />
      ) : null}
      {rules ? <GrupoReglas state={state} onClose={() => setRules(false)} /> : null}
    </div>
  );
};
