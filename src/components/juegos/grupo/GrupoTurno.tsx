"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { PosterImage } from "@/components/PosterImage";
import { Cara, colorOf } from "@/components/juegos/grupo/GrupoMarcador";
import type { Forma } from "@/components/juegos/grupo/forma";
import { Ic } from "@/components/juegos/piezas/Ic";
import { Boleto, cabe } from "@/components/juegos/piezas/Piezas";
import { cn } from "@/lib/cn";
import { currentCategory, currentPair, GRUPO_CATEGORIES, GRUPO_LENGTHS, GRUPO_TEAM_NAMES, isFinal, type GrupoFilm, type GrupoState } from "@/lib/juegos/grupo/core";
import { boletosOf, butacasOf, despues } from "@/lib/juegos/grupo/mesa";
import { tmdbProfileUrl } from "@/lib/tmdb-images";

/** A card's picture: the poster of a film, the TMDB photo of a person (Actores). */
export const imagenDe = (film: Pick<GrupoFilm, "posterPath" | "person"> | null | undefined) => (film?.person ? tmdbProfileUrl(film.posterPath, "h632") : (film?.posterPath ?? null));

/** A poster filling its box. Decorative: the title is always written next to it. */
export const Cartel = ({ film, sizes, className, style, priority }: { film: GrupoFilm; sizes: string; className?: string; style?: CSSProperties; priority?: boolean }) => (
  <div className={cn("jg-cartel", film.person && "jg-cartel--persona", className)} style={style} aria-hidden="true">
    <PosterImage name={film.name} posterPath={imagenDe(film)} ratio="fill" responsive sizes={sizes} priority={priority} />
  </div>
);

const conjuncion = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`);

/** «Categoría 1 de 4»: a wall with the films that are coming. */
export const Categoria = ({ state, forma, onBegin }: { state: GrupoState; forma: Forma; /** Missing in a game room: whoever starts does it on their own phone (FIL-124). */ onBegin?: () => void }) => {
  const id = currentCategory(state);
  const category = GRUPO_CATEGORIES[id];
  const rounds = GRUPO_LENGTHS[state.length];
  const player = state.players[state.turn];
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), [state.categoryIndex, state.round]);
  const wall = (state.decks[id] ?? []).slice(state.cursor[id] ?? 0, (state.cursor[id] ?? 0) + 5);
  const next = despues(state);
  const who = player?.team ? `${GRUPO_TEAM_NAMES[player.team]}, con ${player.name}` : (player?.name ?? "");
  // The last category of the night (FIL-I97): worth double, and whoever is behind starts.
  const final = isFinal(state);
  const behind = final && state.players.length > 1 && state.steal === 0 && butacasOf(state).some((each, _, all) => each.points !== all[0]!.points);
  return (
    <main className="jg-categoria" data-grupo="categoria" data-final={final ? "true" : undefined}>
      <div className="jg-muro" aria-hidden="true">
        {wall.map((film) => (
          <Cartel key={film.id} film={film} sizes="(orientation: portrait) 40vw, 20vw" priority />
        ))}
      </div>
      <div className="jg-categoria-texto jg-sube">
        <div className="jg-categoria-cabeza">
          <span className="jg-sf jg-neon" aria-hidden="true">
            {final ? "×2" : state.categoryIndex + 1}
          </span>
          <div>
            <p className="jg-categoria-donde">
              {final ? (
                <b className="jg-categoria-final">Función final · todo vale doble</b>
              ) : (
                <>
                  Categoría {state.categoryIndex + 1} de {state.categories.length}
                  {rounds === 1 ? "" : ` · vuelta ${state.round}${rounds ? ` de ${rounds}` : ""}`}
                </>
              )}
            </p>
            <h1 className="jg-sf" style={{ "--letras": category.label.length } as CSSProperties}>
              {category.label}
            </h1>
            <p className="jg-categoria-ask">
              {final ? "Las últimas diez" : `Diez ${category.subject === "person" ? "personas" : "películas"}`}. {category.ask}
              {behind ? ` Empieza quien va ${player?.team ? "abajo" : "en último lugar"}.` : ""}
            </p>
          </div>
        </div>
        <div className="jg-categoria-pie">
          {forma === "tele" ? (
            <ol aria-label="Categorías de esta vuelta">
              <li aria-current="true">{category.label}</li>
              {next.slice(0, 3).map((label) => (
                <li key={label}>{label}</li>
              ))}
              {next.length > 3 ? <li>y {next.length - 3} más</li> : null}
            </ol>
          ) : next.length > 0 ? (
            <p>Después: {conjuncion(next)}</p>
          ) : null}
          {onBegin ? (
            <button ref={button} type="button" onClick={onBegin} className="jg-cristal jg-press" data-grupo="empezar-categoria">
              {state.steal > 0 && player ? `Roba ${who}` : who ? `Empieza ${who}` : "Empezar"}
              <Ic name="sig" size={forma === "tele" ? 26 : 21} />
            </button>
          ) : (
            <p className="jg-categoria-quien" data-grupo="empieza">
              {state.steal > 0 && player ? `Roba ${who}` : who ? `Empieza ${who}` : ""}
            </p>
          )}
        </div>
      </div>
    </main>
  );
};

/** «Vas 3.º · a 16 de Gaby», or the teams' score. */
export const lugarDe = (state: GrupoState) => {
  const player = state.players[state.turn];
  if (!player) return "";
  if (state.mode === "equipos") {
    const mates = state.players.filter((each) => each.team === player.team && each.id !== player.id).map((each) => each.name);
    return `por ${GRUPO_TEAM_NAMES[player.team!]}${mates.length > 0 && mates.length <= 3 ? `, con ${conjuncion(mates)}` : ""}`;
  }
  if (state.players.length === 1) return `Llevas ${player.points}`;
  const sorted = [...state.players].sort((a, b) => b.points - a.points);
  const leader = sorted[0]!;
  const rank = sorted.findIndex((each) => each.points === player.points) + 1;
  if (leader.points === 0) return "Nadie ha sumado todavía";
  if (rank === 1) return sorted[1]!.points === player.points ? `Empatas en primero, con ${player.points}` : `Vas primero, con ${player.points}`;
  return `Vas ${rank}.º · a ${leader.points - player.points} de ${leader.name}`;
};

/** What happened in the turn that just ended. */
const recapDe = (state: GrupoState) => {
  const recap = state.recap;
  const who = state.players.find((player) => player.id === recap?.playerId);
  if (!recap || !who) return null;
  const name = who.team ? GRUPO_TEAM_NAMES[who.team] : who.name;
  switch (recap.kind) {
    case "banked":
      return `${name} se plantó con ${recap.points}`;
    case "lost":
      return `${name} perdió un bote de ${recap.points}`;
    case "stolen":
      return who.team ? `${name} se robó ${recap.points}` : `${name} se llevó ${recap.points} de rebote`;
    case "failed":
      return who.team ? `El robo de ${name} no salió` : `El rebote se quemó con ${name}`;
    default:
      return recap.points > 0 ? `${name} cerró su turno con +${recap.points}` : null;
  }
};

const Fondo = ({ film }: { film: GrupoFilm | null | undefined }) => (film ? <Cartel film={film} sizes="50vw" className="jg-turno-fondo" /> : null);

/** «Le toca a…»: a ticket in the person's color, with their monstruito. */
const LeToca = ({ state, forma, onStart }: { state: GrupoState; forma: Forma; onStart?: () => void }) => {
  const player = state.players[state.turn]!;
  const tono = colorOf(state);
  const recap = recapDe(state);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), [state.turn]);
  const seconds = state.timer > 0 ? `${state.timer} s por jugada` : "Sin tiempo";
  const place = lugarDe(state);
  const width = forma === "tele" ? [200, 385] : forma === "acostado" ? [104, 230] : [92, 300];
  return (
    <main className="jg-letoca" data-grupo="turno">
      <Fondo film={currentPair(state)?.[0]} />
      <div className="jg-pase jg-entra" style={{ background: tono.color, color: tono.tinta }}>
        <div className="jg-pase-foto" aria-hidden="true">
          <i style={{ background: tono.hondo }} />
          <div className="jg-brinca">
            <Cara state={state} busto className="jg-pase-cara" />
          </div>
        </div>
        <div className="jg-pase-texto">
          <p>{player.team ? `Le toca a ${GRUPO_TEAM_NAMES[player.team]}, con` : "Le toca a"}</p>
          <h1 className="jg-sf" style={cabe(player.name, width[0]!, width[1]!, 0.5)}>
            {player.name}
          </h1>
        </div>
        {forma === "tel" ? null : <p className="jg-pase-lugar jg-num">{player.team ? marcadorEquipos(state) : place}</p>}
        {onStart ? (
          <button ref={button} type="button" onClick={onStart} className="jg-pase-boton jg-press" data-grupo="empezar-turno">
            <span className="jg-pase-flecha" aria-hidden="true">
              <Ic name="sig" size={forma === "tele" ? 48 : 36} />
            </span>
            <span className="jg-pase-empezar">
              <b>Empezar</b>
              <span>{forma === "tel" ? (player.team ? marcadorEquipos(state) : place) : seconds}</span>
            </span>
          </button>
        ) : (
          <div className="jg-pase-boton" data-grupo="juega-lejos">
            <span className="jg-pase-empezar">
              <b>En su teléfono</b>
              <span>{seconds}</span>
            </span>
          </div>
        )}
      </div>
      {recap ? <p className="jg-letoca-recap">{recap}</p> : null}
    </main>
  );
};

const marcadorEquipos = (state: GrupoState) =>
  butacasOf(state)
    .map((team) => `${team.name} ${team.points}`)
    .join(" · ");

/** «¡Robo!»: the other team has one answer for the pot. Without teams it is «¡Rebote!», for whoever follows (FIL-I97). */
const Robo = ({ state, forma, onStart }: { state: GrupoState; forma: Forma; onStart?: () => void }) => {
  const player = state.players[state.turn]!;
  const team = player.team;
  const loser = state.players.find((each) => each.id === state.recap?.playerId);
  const dropped = team ? GRUPO_TEAM_NAMES[team === "naranja" ? "azul" : "naranja"] : (loser?.name ?? "");
  const pair = currentPair(state);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  return (
    <main className="jg-robo" data-grupo="turno" data-equipo={team ?? "nadie"} data-rebote={team ? undefined : "true"}>
      <div className="jg-robo-fondo" aria-hidden="true">
        {pair?.map((film) => (
          <Cartel key={film.id} film={film} sizes="50vw" />
        ))}
      </div>
      <div className="jg-robo-texto">
        <p className="jg-robo-quien">{dropped ? `${dropped} falló y suelta el bote` : "El bote quedó suelto"}</p>
        <h1 className="jg-sf jg-estampa">{team ? "¡Robo!" : "¡Rebote!"}</h1>
        <div className="jg-robo-pie">
          <div>
            <ol className="jg-boletos" aria-label="El bote">
              {boletosOf(state, { asking: false, settled: false }).map((ticket) => (
                <Boleto key={ticket.value} calor={ticket.calor}>
                  {ticket.value}
                </Boleto>
              ))}
            </ol>
            <p>
              <b>
                {state.steal} {state.steal === 1 ? "punto" : "puntos"}
              </b>{" "}
              en juego, una sola respuesta
              {team ? "" : ". Si falla, se quema"}
            </p>
          </div>
          {onStart ? (
            <button ref={button} type="button" onClick={onStart} className="jg-cristal jg-press" data-grupo="empezar-turno">
              <Cara state={state} className="jg-robo-cara" />
              Responde {player.name}
              {forma === "tele" && team ? ` por ${GRUPO_TEAM_NAMES[team]}` : ""}
              <Ic name="sig" size={forma === "tele" ? 28 : 21} />
            </button>
          ) : (
            <p className="jg-robo-lejos" data-grupo="juega-lejos">
              <Cara state={state} className="jg-robo-cara" />
              Responde {player.name}, en su teléfono
            </p>
          )}
        </div>
      </div>
    </main>
  );
};

export const Relevo = (props: { state: GrupoState; forma: Forma; /** Missing in a game room: the turn starts on the person's phone (FIL-124). */ onStart?: () => void }) => {
  if (!props.state.players[props.state.turn]) return null;
  return props.state.steal > 0 ? <Robo {...props} /> : <LeToca {...props} />;
};
