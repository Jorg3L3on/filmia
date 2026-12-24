"use client";

import { useEffect, useRef } from "react";
import { butaca, Monstruito, type Gesto } from "@/components/juegos/monstruitos/Monstruito";
import type { Forma } from "@/components/juegos/grupo/forma";
import { critterOf, GRUPO_TEAM_NAMES, seatOf, type GrupoState, type GrupoTeamId } from "@/lib/juegos/grupo/core";
import { primero, quienSuma } from "@/lib/juegos/grupo/mesa";

export const EQUIPO: Record<GrupoTeamId, { color: string; tinta: string; hondo: string }> = {
  naranja: { color: "#ff9466", tinta: "#2a1206", hondo: "#8a3213" },
  azul: { color: "#8fb4ff", tinta: "#0b1630", hondo: "#2c4594" },
};

/** The color of whoever plays: their team's, or their seat's. */
export const colorOf = (state: GrupoState, index = state.turn) => {
  const player = state.players[index]!;
  return player.team ? EQUIPO[player.team] : butaca(seatOf(state.players, player));
};

/** The monstruito of a player, by their place in the list. */
export const Cara = ({ state, index = state.turn, gesto, size, busto, className }: { state: GrupoState; index?: number; gesto?: Gesto; size?: number | string; busto?: boolean; className?: string }) => {
  const player = state.players[index];
  if (!player) return null;
  return <Monstruito critter={critterOf(state.players, player)} seat={seatOf(state.players, player)} gesto={gesto} size={size} busto={busto} className={className} />;
};

/** The scoreboard: everyone's seat with their points; whoever plays is lit in their color. */
export const Marcador = ({ state, forma, points, gestos }: { state: GrupoState; forma: Forma; points: ReadonlyMap<string, number>; gestos: ReadonlyMap<string, Gesto> }) => {
  const strip = useRef<HTMLOListElement>(null);
  const turn = quienSuma(state);
  useEffect(() => {
    const list = strip.current;
    const node = list?.querySelector<HTMLElement>("[aria-current]");
    if (list && node && list.scrollWidth > list.clientWidth) list.scrollTo({ left: node.offsetLeft - (list.clientWidth - node.offsetWidth) / 2, behavior: "smooth" });
  }, [turn]);
  const first = primero(points);
  const teams = state.teams.length > 0;
  const entries = teams
    ? state.teams.map((team) => ({ id: team.id as string, name: GRUPO_TEAM_NAMES[team.id], index: -1, ...EQUIPO[team.id] }))
    : state.players.map((player, index) => ({ id: player.id, name: player.name, index, ...colorOf(state, index) }));
  const count = entries.length;
  return (
    <ol ref={strip} className="jg-marcador" aria-label={teams ? "Marcador por equipos" : "Marcador"} data-equipos={teams ? "true" : undefined} data-cuantos={count <= 6 ? "pocos" : count <= 10 ? "medios" : "muchos"}>
      {entries.map((entry) => {
        const on = entry.id === turn;
        const score = points.get(entry.id) ?? 0;
        const named = teams || (forma === "tele" ? on || count <= 6 : forma === "acostado" && on && count <= 6);
        return (
          <li
            key={entry.id}
            className="jg-ficha"
            data-ficha={entry.id}
            data-on={on ? "true" : undefined}
            aria-current={on ? "true" : undefined}
            style={on ? { background: entry.color, color: entry.tinta } : undefined}
          >
            {teams ? <i className="jg-ficha-punto" aria-hidden="true" style={{ background: on ? entry.tinta : entry.color }} /> : <Cara state={state} index={entry.index} gesto={gestos.get(entry.id)} className="jg-ficha-cara" />}
            <span className={named ? "jg-ficha-nombre" : "sr-only"}>{entry.name}</span>
            <b className="jg-sf jg-num" data-grupo="puntos">
              {score}
            </b>
            {first === entry.id ? (
              <span className="jg-ficha-lider jg-estampa jg-num" aria-label="va primero" role="img">
                1.º
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
};
