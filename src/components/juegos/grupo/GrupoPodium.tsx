"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { saveGrupoFilm } from "@/app/extras/mayor-o-menor/grupo/actions";
import { PosterImage } from "@/components/PosterImage";
import { Avatar, Icon, RoundButton } from "@/components/juegos/grupo/GrupoParts";
import { cn } from "@/lib/cn";
import { filmsOfTheNight, podium, type GrupoState } from "@/lib/juegos/grupo/core";
import { playGrupoSound } from "@/lib/juegos/grupo/sound";
import { showActionError } from "@/lib/toast-alerts";
import { focusRing } from "@/lib/ui";

/**
 * The end of the night (FIL-I70-5, board T-6): podium 2.º–1.º–3.º, the rest of the table, the films
 * that came up (each one to Quiero ver) and another partida with the same group.
 */

const PLACE_HEIGHT = { 1: "grupo-step--1", 2: "grupo-step--2", 3: "grupo-step--3" } as const;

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
        "absolute bottom-1.5 right-1.5 grid size-9 place-items-center rounded-full border text-paper shadow-[0_6px_14px_-6px_#000] transition-colors",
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
  const ranked = podium(state.players);
  const indexOf = (id: string) => state.players.findIndex((player) => player.id === id);
  const night = filmsOfTheNight(state);
  const winner = ranked[0];
  const second = ranked[1];
  const scored = winner != null && winner.points > 0;
  const tieLine =
    scored && second && second.points === winner.points
      ? winner.best > second.best
        ? `Empate a ${winner.points}: gana la racha más larga, de ${winner.best}.`
        : `Empate a ${winner.points} y en racha: gana quien va antes en la lista.`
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
          <h1 className="grupo-title">{scored ? `${winner.name} gana la noche` : "Nadie sumó esta vez"}</h1>
          {tieLine ? <p className="text-sm text-fog">{tieLine}</p> : null}
        </div>
        <RoundButton label="Ajustes de la partida" onClick={onGear} className="grupo-gear-button">
          <Icon name="gear" className="size-[1.35em]" />
        </RoundButton>
      </header>

      <div className="grupo-podium-body">
        <div className="grupo-podium-main">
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
          {ranked.length > 3 ? (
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

        <aside className="grupo-night" aria-labelledby="grupo-night-title">
          <h2 id="grupo-night-title" className="font-serif text-xl font-semibold text-paper">
            {night.length === 1 ? "La película de la noche" : `Las ${night.length} películas de la noche`}
          </h2>
          <p className="text-sm leading-snug text-fog">¿Alguna se les antojó? Guárdala en Quiero ver.</p>
          {night.length > 0 ? (
            <ul className="grupo-night-grid">
              {night.map((film) => (
                <li key={film.id} className="relative overflow-hidden rounded-xl border border-white/10" title={film.year ? `${film.name} (${film.year})` : film.name}>
                  <div className="aspect-[2/3]">
                    <PosterImage name={film.name} posterPath={film.posterPath} tmdbSize="w185" ratio="fill" sizes="96px" />
                  </div>
                  <SaveFilm id={film.id} name={film.name} />
                </li>
              ))}
            </ul>
          ) : null}
        </aside>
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
