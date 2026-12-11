"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { saveGrupoFilm } from "@/app/extras/mayor-o-menor/grupo/actions";
import { PosterImage } from "@/components/PosterImage";
import { Avatar, Icon, RoundButton } from "@/components/juegos/grupo/GrupoParts";
import { cn } from "@/lib/cn";
import { bestAnswerer, filmsOfTheNight, GRUPO_TEAM_NAMES, podium, sharedFirstLine, teamPodium, type GrupoState } from "@/lib/juegos/grupo/core";
import { playGrupoSound } from "@/lib/juegos/grupo/sound";
import { showActionError } from "@/lib/toast-alerts";
import { focusRing } from "@/lib/ui";

/**
 * The end of the night (FIL-I70-5, board T-6; per mode in FIL-I71-4, board E-5): podium 2.º–1.º–3.º
 * (in «Equipos», the two teams with their people), the moments of the night, the rest of the
 * table, the films that came up (each one to Quiero ver) and another partida with the same group.
 */

/** «Bote más grande», «Mejor robo», «Más aciertos»: only the ones that happened. */
const momentsOf = (state: GrupoState) => {
  const nameOf = (id: string) => state.players.find((player) => player.id === id)?.name ?? "";
  const moments: { label: string; who: string; value: string }[] = [];
  if (state.bestPot)
    moments.push({
      label: "Bote más grande",
      who: state.bestPot.team ? `${GRUPO_TEAM_NAMES[state.bestPot.team]} · ${nameOf(state.bestPot.playerId)}` : nameOf(state.bestPot.playerId),
      value: `${state.bestPot.points}`,
    });
  if (state.bestSteal)
    moments.push({
      label: "Mejor robo",
      who: state.bestSteal.team ? `${GRUPO_TEAM_NAMES[state.bestSteal.team]} · ${nameOf(state.bestSteal.playerId)}` : nameOf(state.bestSteal.playerId),
      value: `${state.bestSteal.points}`,
    });
  const sharp = state.players.length > 1 ? bestAnswerer(state.players) : null;
  if (sharp)
    moments.push({
      label: "Más aciertos",
      who: sharp.name,
      value: `${sharp.hits}`,
    });
  const streak = state.players.reduce((top, player) => (player.best > (top?.best ?? 0) ? player : top), null as (typeof state.players)[number] | null);
  if (streak && streak.best >= 3 && state.mode === "clasico")
    moments.push({
      label: "Racha más larga",
      who: streak.name,
      value: `${streak.best}`,
    });
  return moments;
};

const PLACE_HEIGHT = {
  1: "grupo-step--1",
  2: "grupo-step--2",
  3: "grupo-step--3",
} as const;

const SaveFilm = ({ id, name }: { id: string; name: string }) => {
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={saved || pending}
      aria-label={saved ? `${name}, en Quiero ver` : `Guardar ${name} en Quiero ver`}
      onClick={() =>
        start(async () => {
          const result = await saveGrupoFilm(id);
          if (result.ok) setSaved(true);
          else showActionError({ title: result.error });
        })
      }
      className={cn(
        "absolute bottom-1 right-1 grid size-11 place-items-center rounded-full border text-paper shadow-[0_6px_14px_-6px_#000] transition-colors",
        saved ? "border-success/60 bg-success text-[#05150c]" : "border-white/25 bg-[#0e1114]/85",
        focusRing,
      )}
    >
      <Icon name={saved ? "check" : "bookmark"} className="size-4" />
    </button>
  );
};

export const GrupoPodium = ({
  state,
  onGear,
  onAgain,
  onNewGroup,
  starting,
}: {
  state: GrupoState;
  onGear: () => void;
  onAgain: () => void;
  onNewGroup: () => void;
  starting: boolean;
}) => {
  const teams = state.mode === "equipos" ? teamPodium(state) : null;
  const ranked = podium(state.players);
  const moments = momentsOf(state);
  const indexOf = (id: string) => state.players.findIndex((player) => player.id === id);
  const night = filmsOfTheNight(state);
  const winner = ranked[0];
  const second = ranked[1];
  const teamTie = teams != null && teams[0]!.points === teams[1]!.points;
  const scored = teams ? teams[0]!.points > 0 : winner != null && winner.points > 0;
  // Equal points and equal streak share the first place (FIL-76): no winner by list order.
  const soloTie = !teams && winner != null && second != null && second.rank === winner.rank;
  const headline = teams
    ? teamTie
      ? scored
        ? `Empate a ${teams[0]!.points}`
        : "Nadie sumó esta vez"
      : `Gana el equipo ${teams[0]!.name}`
    : scored && winner
      ? soloTie
        ? `Empate a ${winner.points}`
        : `${winner.name} gana la noche`
      : "Nadie sumó esta vez";
  const tieLine =
    !teams && scored && winner && second && second.points === winner.points
      ? soloTie
        ? sharedFirstLine(winner.best)
        : `Empate a ${winner.points}: gana la racha más larga, de ${winner.best}.`
      : null;
  const order = [ranked[1], ranked[0], ranked[2]].filter((each) => each != null);
  const sounded = useRef(false);
  useEffect(() => {
    if (sounded.current) return;
    sounded.current = true;
    if (state.sound) playGrupoSound("podium");
  }, [state.sound]);

  return (
    <div className="grupo-podium" data-grupo="podio">
      <header className="grupo-top">
        <div className="min-w-0 flex-1">
          <p className="grupo-eyebrow">Fin de la partida</p>
          <h1 className="grupo-title">{headline}</h1>
          {tieLine ? <p className="text-sm text-fog">{tieLine}</p> : null}
        </div>
        <RoundButton label="Ajustes de la partida" onClick={onGear} className="grupo-gear-button">
          <Icon name="gear" className="size-[1.35em]" />
        </RoundButton>
      </header>

      <div className="grupo-podium-body">
        <div className="grupo-podium-main">
          {teams ? (
            <ol className="grupo-steps grupo-steps--teams" aria-label="Podio por equipos">
              {[teams[1]!, teams[0]!].map((team) => {
                const rank = teamTie ? 1 : team.rank;
                return (
                  <li
                    key={team.id}
                    className={cn("grupo-step", `grupo-step--team-${team.id}`, PLACE_HEIGHT[rank as 1 | 2])}
                    data-rank={rank}
                    data-grupo-team={team.id}
                  >
                    <ul className="grupo-step-crew" aria-label={`Equipo ${team.name}`}>
                      {team.members.map((member) => (
                        <li key={member.id} title={member.name}>
                          <Avatar index={indexOf(member.id)} name={member.name} className="grupo-step-crew-av" />
                        </li>
                      ))}
                    </ul>
                    <span className="grupo-step-name">{team.name}</span>
                    <b className="grupo-step-pts">{team.points}</b>
                    <span className="grupo-step-block" aria-hidden="true">
                      {rank}
                    </span>
                    <span className="sr-only">
                      Lugar {rank}: {team.members.map((member) => member.name).join(", ")}
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <ol className="grupo-steps" aria-label="Podio">
              {order.map((player) => (
                <li key={player.id} className={cn("grupo-step", PLACE_HEIGHT[player.rank as 1 | 2 | 3])} data-rank={player.rank}>
                  <Avatar index={indexOf(player.id)} name={player.name} className="grupo-step-av" />
                  <span className="grupo-step-name">{player.name}</span>
                  <b className="grupo-step-pts">{player.points}</b>
                  <span className="grupo-step-block" aria-hidden="true">
                    {player.rank}
                  </span>
                  <span className="sr-only">Lugar {player.rank}</span>
                </li>
              ))}
            </ol>
          )}
          {moments.length > 0 ? (
            <ul className="grupo-moments" aria-label="Momentos de la noche">
              {moments.map((moment) => (
                <li key={moment.label} className="grupo-moment">
                  <span className="grupo-moment-label">{moment.label}</span>
                  <b className="grupo-moment-value">{moment.value}</b>
                  <span className="grupo-moment-who">{moment.who}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {!teams && ranked.length > 3 ? (
            <ol className="grupo-rest" start={4} aria-label="El resto">
              {ranked.slice(3).map((player) => (
                <li key={player.id} className="flex min-h-11 min-w-0 items-center gap-2.5 border-t border-line py-1.5">
                  <span className="w-6 text-right text-sm tabular-nums text-fog">{player.rank}</span>
                  <Avatar index={indexOf(player.id)} name={player.name} className="size-7 text-xs" />
                  <span className="min-w-0 flex-1 truncate font-semibold text-paper">{player.name}</span>
                  <b className="font-serif text-lg tabular-nums text-paper">{player.points}</b>
                </li>
              ))}
            </ol>
          ) : null}
        </div>

        {/* Only «Actores» played: no film to save, so no aside (FIL-I72-3). */}
        {night.length > 0 ? (
        <aside className="grupo-night" aria-labelledby="grupo-night-title">
          <h2 id="grupo-night-title" className="font-serif text-xl font-semibold text-paper">
            {night.length === 1 ? "La película de la noche" : `Las ${night.length} películas de la noche`}
          </h2>
          <p className="text-sm leading-snug text-fog">¿Alguna se les antojó? Guárdala en Quiero ver.</p>
          <ul className="grupo-night-reel" aria-label="Películas de la noche">
            {night.map((film) => (
              <li key={film.id} className="grupo-night-card">
                <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/10 shadow-[0_18px_30px_-18px_#000]">
                  <PosterImage name={film.name} posterPath={film.posterPath} tmdbSize="w342" ratio="fill" sizes="(min-width: 1024px) 12rem, 40vw" />
                  <SaveFilm id={film.id} name={film.name} />
                </div>
                <p className="mt-2 line-clamp-2 text-sm font-semibold leading-tight text-paper">{film.name}</p>
                {film.year ? <p className="text-xs tabular-nums text-fog">{film.year}</p> : null}
              </li>
            ))}
          </ul>
        </aside>
        ) : null}
      </div>

      <footer className="grupo-podium-actions">
        <button type="button" onClick={onNewGroup} className={cn("grupo-key", focusRing)}>
          Cambiar el grupo
        </button>
        <button type="button" disabled={starting} onClick={onAgain} className={cn("grupo-key grupo-key--hi", focusRing)} data-grupo="otra">
          {starting ? "Barajando…" : "Otra partida, mismo grupo"}
        </button>
      </footer>
    </div>
  );
};
