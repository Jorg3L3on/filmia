"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type Dispatch, type ReactNode } from "react";
import { PosterImage } from "@/components/PosterImage";
import { Avatar, avatarRgb, Icon, RoundButton, Segmented, Switch } from "@/components/juegos/grupo/GrupoParts";
import { PotClock } from "@/components/juegos/TimerRing";
import { cn } from "@/lib/cn";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import {
  currentCategory,
  currentPair,
  GRUPO_ADJUST,
  GRUPO_CATEGORIES,
  visibleYear,
  GRUPO_LENGTHS,
  GRUPO_MAX_PLAYERS,
  GRUPO_STEPS_PER_CATEGORY,
  GRUPO_TIMER_OPTIONS,
  GRUPO_TEAM_NAMES,
  nextHidden,
  nextWorth,
  playsForPot,
  matesLine,
  teamMembers,
  type GrupoAction,
  type GrupoFilm,
  type GrupoGuess,
  type GrupoState,
  type GrupoTeamId,
} from "@/lib/juegos/grupo/core";
import { playGrupoSound } from "@/lib/juegos/grupo/sound";
import { usePrefersReducedMotion } from "@/lib/motion";
import { tmdbPosterUrl, tmdbProfileUrl } from "@/lib/tmdb-images";

/** A card's picture: the poster of a film, the TMDB photo of a person (Actores). Full URLs pass through `PosterImage`. */
const cardImage = (film: Pick<GrupoFilm, "posterPath" | "person"> | null | undefined, size: "poster" | "small" = "poster") =>
  film?.person ? tmdbProfileUrl(film.posterPath, size === "poster" ? "h632" : "w185") : (film?.posterPath ?? null);
import { focusRing } from "@/lib/ui";

/**
 * The shared screen (FIL-I70-4; redesigned in FIL-I71-3, boards N-1 … N-4, V-2 and E-2 … E-4): two
 * big posters face each other with their number on a tag, and the middle column says whose turn
 * it is, what is at stake and what to press. Between turns, «Le toca a…» fills the screen.
 * Landscape (a TV) puts the posters on the sides; portrait (a phone held up) puts them side by
 * side on top. Sizes follow the screen (`--u`, see `.grupo-screen`). The hidden number is only in
 * the deck: nothing on screen, gear included, shows it before the answer.
 */

const COUNT_MS = 1100;

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** The revealed number counting up for `runKey` (one answer); null shows `target` at once. */
const useCountUp = (target: number, runKey: string | null, onTick: () => void) => {
  const [progress, setProgress] = useState<{ key: string; t: number } | null>(null);
  const tick = useRef(onTick);
  useEffect(() => {
    tick.current = onTick;
  });
  useEffect(() => {
    if (!runKey) return;
    const started = performance.now();
    let frame = 0;
    let lastTick = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / COUNT_MS);
      setProgress({ key: runKey, t });
      if (now - lastTick > 90 && t < 0.92) {
        lastTick = now;
        tick.current();
      }
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [runKey]);
  if (!runKey) return { value: target, done: true };
  const t = progress?.key === runKey ? progress.t : 0;
  return { value: target * easeOut(t), done: t >= 1 };
};

/** The longest word of a title: the name's size makes it fit, so it never breaks mid-word. */
const longestWord = (name: string) => Math.max(1, ...name.split(/\s+/).map((word) => word.length));

const ambientOf = (film: GrupoFilm | undefined, fallback: string) => (film?.posterAmbient ? `rgb(${film.posterAmbient} / .3)` : fallback);

/** Each team's color as channels, for the ring around whoever plays (same as .grupo-team). */
const TEAM_RGB: Record<GrupoTeamId, string> = {
  naranja: "255 148 102",
  azul: "143 180 255",
};

export const TEAM_TEXT: Record<GrupoTeamId, string> = {
  naranja: "text-[#ff9466]",
  azul: "text-[#8fb4ff]",
};
const otherTeamOf = (team: GrupoTeamId): GrupoTeamId => (team === "naranja" ? "azul" : "naranja");

/** One side of the duel: the poster, the number on its tag, the title and the original title. */
const FilmSide = ({
  film,
  side,
  caption,
  shown,
  tone,
  delta,
  live,
  year,
}: {
  film: GrupoFilm;
  side: "left" | "right";
  caption: string;
  /** The number on screen, already formatted; null keeps the «?». */
  shown: string | null;
  tone: "shown" | "hidden" | "counting" | "ok" | "no";
  delta: string | null;
  /** The film being asked about. */
  live?: boolean;
  /** The year under the title; null when the category keeps it hidden. */
  year?: number | null;
}) => (
  <article className={cn("grupo-side", side === "right" && "grupo-side--right")} data-grupo-card={side} data-tone={tone}>
    <div className={cn("grupo-art", live && "grupo-art--live")}>
      <PosterImage name={film.name} posterPath={cardImage(film)} priority tmdbSize="w500" sizes="(orientation: landscape) 30vh, 45vw" ratio="fill" />
    </div>
    <div className={cn("grupo-tag", `grupo-tag--${tone}`)}>
      <span className="grupo-caption">{caption}</span>
      <span className="grupo-value" data-grupo="valor">
        {shown ?? "?"}
      </span>
      {delta ? <span className="grupo-delta">{delta}</span> : null}
    </div>
    <div className="grupo-film" style={{ "--grupo-word": longestWord(film.name) } as CSSProperties}>
      <h2 className="grupo-film-name">{film.name}</h2>
      {/* Only the original title is cut on a narrow card; the year always shows (FIL-76). */}
      <p className="grupo-film-meta">
        {film.originalName ? <span className="grupo-film-meta-title">{film.originalName}</span> : null}
        {year ? <span className="grupo-film-meta-year">{film.originalName ? ` · ${year}` : year}</span> : null}
      </p>
    </div>
  </article>
);

const Crown = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="grupo-crown">
    <path d="M3 18h18l-1.6-9.5-4.4 3.8L12 5.5l-3 6.8-4.4-3.8z" />
  </svg>
);

/** Who is ahead (several on a tie), only once someone scored. */
const leadersOf = (values: number[]) => {
  const top = Math.max(0, ...values);
  return top > 0 ? values.map((value) => value === top) : values.map(() => false);
};

const Scoreboard = ({ state, plus }: { state: GrupoState; plus: { id: string; points: number } | null }) => {
  const strip = useRef<HTMLOListElement>(null);
  const turnId = state.players[state.turn]?.id;
  useEffect(() => {
    const node = strip.current?.querySelector<HTMLElement>("[data-turn='true']");
    node?.scrollIntoView({
      block: "nearest",
      inline: "center",
      behavior: "smooth",
    });
  }, [turnId]);

  if (state.mode === "equipos") {
    const playing = state.players[state.turn]?.team;
    const leads = leadersOf(state.teams.map((team) => team.points));
    return (
      <ol ref={strip} className="grupo-score grupo-score--teams" aria-label="Marcador por equipos">
        {state.teams.map((team, index) => {
          const on = team.id === playing;
          return (
            <li
              key={team.id}
              className={cn("grupo-team", `grupo-team--${team.id}`, on && "grupo-team--on")}
              data-turn={on ? "true" : undefined}
              aria-current={on ? "true" : undefined}
            >
              {leads[index] ? <Crown /> : null}
              <span className="grupo-team-dot" aria-hidden="true" />
              <span className="grupo-team-text">
                <span className="grupo-team-name">{GRUPO_TEAM_NAMES[team.id]}</span>
                <span className="grupo-team-members">
                  {teamMembers(state, team.id)
                    .map((player) => player.name)
                    .join(", ")}
                </span>
              </span>
              <b className="grupo-team-pts">{team.points}</b>
              {plus?.id === team.id ? (
                <span className="grupo-plus juego-plus-one" aria-hidden="true">
                  +{plus.points}
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    );
  }

  const leads = leadersOf(state.players.map((player) => player.points));
  return (
    <ol ref={strip} className="grupo-score" aria-label="Marcador">
      {state.players.map((player, index) => {
        const on = player.id === turnId;
        return (
          <li
            key={player.id}
            className={cn("grupo-pill", on && "grupo-pill--on", leads[index] && "grupo-pill--lead")}
            data-turn={on ? "true" : undefined}
            aria-current={on ? "true" : undefined}
          >
            {leads[index] ? <Crown /> : null}
            <Avatar index={index} name={player.name} className="grupo-pill-av" />
            <span className="grupo-pill-name">{player.name}</span>
            <b className="grupo-pill-pts">{player.points}</b>
            {plus?.id === player.id ? (
              <span className="grupo-plus juego-plus-one" aria-hidden="true">
                +{plus.points}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
};

/** «Categoría 2 de 4»: the full-screen card between stints (board T-4). */
const CategoryCard = ({ state, onBegin, preload }: { state: GrupoState; onBegin: () => void; preload: GrupoFilm[] }) => {
  const category = GRUPO_CATEGORIES[currentCategory(state)];
  const rounds = GRUPO_LENGTHS[state.length];
  const player = state.players[state.turn];
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), [state.categoryIndex, state.round]);
  const who = player?.team ? `${GRUPO_TEAM_NAMES[player.team]} (${player.name})` : player?.name;
  return (
    <div className="grupo-intro" data-grupo="categoria">
      <div className="grupo-fan" aria-hidden="true">
        {preload.slice(0, 3).map((film, index) => (
          <span key={film.id} className={cn("grupo-fan-card", `grupo-fan-card--${index}`)}>
            <PosterImage name="" posterPath={cardImage(film, "small")} tmdbSize="w342" ratio="fill" sizes="20vh" />
          </span>
        ))}
      </div>
      <p className="grupo-intro-eyebrow">
        Categoría {state.categoryIndex + 1} de {state.categories.length}
        {rounds === 1 ? "" : ` · vuelta ${state.round}${rounds ? ` de ${rounds}` : ""}`}
      </p>
      <h2 className="grupo-intro-title">{category.label}</h2>
      <p className="grupo-intro-ask">{category.ask}</p>
      <ul className="grupo-intro-chips" aria-label="Categorías de la partida">
        {state.categories.map((id, index) => (
          <li key={id} className={cn("grupo-chip", index === state.categoryIndex && "grupo-chip--on", index < state.categoryIndex && "opacity-50")}>
            {GRUPO_CATEGORIES[id].label}
          </li>
        ))}
      </ul>
      <button ref={button} type="button" onClick={onBegin} className={cn("grupo-next grupo-intro-go", focusRing)} data-grupo="empezar-categoria">
        {state.steal > 0 && player?.team ? `Robo de ${GRUPO_TEAM_NAMES[player.team]}: ${player.name}` : who ? `Empieza ${who}` : "Empezar"}
      </button>
    </div>
  );
};

/** «los 6», or «el punto» for one. */
const thePoints = (points: number) => (points === 1 ? "el punto" : `los ${points}`);

const ordinal = (rank: number) => `${rank}.º`;

/** «Vas 3.º · a 16 de Gaby», or the teams' score. */
const standingLine = (state: GrupoState) => {
  const player = state.players[state.turn];
  if (!player) return "";
  if (state.mode === "equipos") return state.teams.map((team) => `${GRUPO_TEAM_NAMES[team.id]} ${team.points}`).join(" · ");
  if (state.players.length === 1) return `Llevas ${player.points}`;
  const sorted = [...state.players].sort((a, b) => b.points - a.points);
  const leader = sorted[0]!;
  const rank = sorted.findIndex((each) => each.points === player.points) + 1;
  if (leader.points === 0) return "Nadie ha sumado todavía";
  if (rank === 1) return player.id === leader.id || player.points === leader.points ? `Vas primero, con ${player.points}` : "";
  return `Vas ${ordinal(rank)} · a ${leader.points - player.points} de ${leader.name}`;
};

/** What happened in the turn that just ended. */
const recapLine = (state: GrupoState) => {
  const recap = state.recap;
  const who = state.players.find((player) => player.id === recap?.playerId);
  if (!recap || !who) return null;
  const team = who.team ? GRUPO_TEAM_NAMES[who.team] : null;
  switch (recap.kind) {
    case "banked":
      return `${team ?? who.name} se plantó con ${recap.points}`;
    case "lost":
      return `${team ?? who.name} perdió un bote de ${recap.points}`;
    case "stolen":
      return `${team} se robó ${recap.points}`;
    case "failed":
      return `El robo de ${team} no salió`;
    default:
      return recap.points > 0 ? `${who.name} cerró su turno con +${recap.points}` : null;
  }
};

/** «Le toca a…» between turns, and «¡Robo!» before a steal (boards N-4 and E-3). */
const Handoff = ({ state, onStart }: { state: GrupoState; onStart: () => void }) => {
  const player = state.players[state.turn];
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), [state.turn, state.steal]);
  if (!player) return null;
  const team = player.team;
  const stealing = state.steal > 0;
  const recap = recapLine(state);
  return (
    <div className={cn("grupo-handoff", stealing && "grupo-handoff--steal")} data-grupo="turno">
      {stealing ? (
        <span className="grupo-steal-badge" aria-hidden="true">
          ¡Robo!
        </span>
      ) : (
        <p className="grupo-intro-eyebrow">Pasa el control</p>
      )}
      <Avatar index={state.turn} name={player.name} className="grupo-handoff-av" />
      <h2 className="grupo-handoff-title">
        {stealing && team ? (
          <>
            Robo de <span className={TEAM_TEXT[team]}>{GRUPO_TEAM_NAMES[team]}</span>
          </>
        ) : team ? (
          <>
            Le toca a <span className={TEAM_TEXT[team]}>{GRUPO_TEAM_NAMES[team]}</span>
          </>
        ) : (
          `Le toca a ${player.name}`
        )}
      </h2>
      <p className="grupo-handoff-sub">{team ? `${stealing ? "Capitán del robo" : "Capitán"}: ${player.name}` : standingLine(state)}</p>
      {stealing ? (
        <p className="grupo-handoff-chip">
          {state.steal} {state.steal === 1 ? "punto" : "puntos"} en juego · una sola respuesta
        </p>
      ) : team ? (
        <p className="grupo-handoff-chip grupo-handoff-chip--plain">{standingLine(state)}</p>
      ) : null}
      <button ref={button} type="button" onClick={onStart} className={cn("grupo-next grupo-handoff-go", focusRing)} data-grupo="empezar-turno">
        {stealing ? "Va el robo" : team ? "Empezar" : "Empezar mi turno"}
      </button>
      {recap && !stealing ? <p className="grupo-handoff-recap">{recap}</p> : null}
    </div>
  );
};

/** The round in the middle: the pot (or the streak in «Clásico»). */
const Orb = ({
  value,
  label,
  tone,
  badge,
  popKey,
  clock,
}: {
  value: number;
  label: string;
  tone: "pot" | "lost" | "steal" | "streak" | "won" | "out";
  badge?: string | null;
  popKey?: string;
  /** The play clock around the pot (FIL-I74-3); null with «Sin tiempo». */
  clock?: ReactNode;
}) => (
  <div
    className={cn("grupo-orb", `grupo-orb--${tone}`)}
    role="img"
    aria-label={`${value} ${label}`}
    data-grupo="bote"
    data-clock={clock ? "true" : undefined}
  >
    <b key={popKey} className={popKey ? "juego-medallion-pop" : undefined}>
      {value}
    </b>
    <span>{label}</span>
    {clock}
    {badge ? <i className="grupo-orb-badge">{badge}</i> : null}
  </div>
);

const Who = ({
  state,
  label,
  name,
  tone,
  mates,
}: {
  state: GrupoState;
  label: ReactNode;
  name: ReactNode;
  tone?: "ok" | "no" | "steal";
  mates?: boolean;
}) => {
  const player = state.players[state.turn];
  const ring = player ? (player.team ? TEAM_RGB[player.team] : avatarRgb(state.turn)) : null;
  const withLine = mates && player ? matesLine(state, player.id) : null;
  return (
    <div className="grupo-who" style={ring ? ({ "--who-ring": ring } as CSSProperties) : undefined} data-grupo="quien">
      {player ? <Avatar index={state.turn} name={player.name} className="grupo-who-av" /> : null}
      <div className="grupo-who-text">
        <span className={cn("grupo-who-label", tone === "ok" && "text-success", tone === "no" && "text-danger", tone === "steal" && "text-star")}>{label}</span>
        <span className="grupo-who-name">{name}</span>
        {withLine ? (
          <span className="grupo-who-mates" data-grupo="con">
            {withLine}
          </span>
        ) : null}
      </div>
    </div>
  );
};

const nextLabel = (state: GrupoState) => {
  const endsStint = state.step + 1 >= GRUPO_STEPS_PER_CATEGORY;
  const rounds = GRUPO_LENGTHS[state.length];
  const lastStint = state.categoryIndex === state.categories.length - 1 && rounds != null && state.round >= rounds;
  if (endsStint && lastStint) return "Ver el podio";
  if (endsStint) return "Siguiente categoría";
  const last = state.last;
  const team = state.players[state.turn]?.team ?? null;
  if (last?.steal && team) return `Le toca a ${GRUPO_TEAM_NAMES[team]}`;
  if (last?.ok || state.players.length === 1) return "Siguiente película";
  if (team && state.turnPoints > 0) return `¡Robo de ${GRUPO_TEAM_NAMES[otherTeamOf(team)]}!`;
  if (team) return `Le toca a ${GRUPO_TEAM_NAMES[otherTeamOf(team)]}`;
  return `Le toca a ${state.players[(state.turn + 1) % state.players.length]?.name ?? ""}`;
};

// ---------------------------------------------------------------------------
// The gear (board T-5)
// ---------------------------------------------------------------------------

type Confirming = "restart" | "finish" | null;

export const GearSheet = ({ state, dispatch, onClose }: { state: GrupoState; dispatch: Dispatch<GrupoAction>; onClose: () => void }) => {
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [draft, setDraft] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const canUndo = state.phase === "reveal" && state.undo != null;
  const playing = state.phase !== "end";

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Tab" && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>("button:not([disabled]), input, a[href]")];
        const first = items[0];
        const last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [onClose]);

  const act = (action: GrupoAction, close = true) => {
    dispatch(action);
    if (close) onClose();
  };

  return (
    <div className="grupo-gear-layer" data-grupo="engrane">
      <button type="button" aria-label="Cerrar ajustes" tabIndex={-1} className="absolute inset-0 cursor-default bg-black/60" onClick={onClose} />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="grupo-gear-title" tabIndex={-1} className="grupo-gear outline-none">
        <div className="flex items-center gap-3">
          <h2 id="grupo-gear-title" className="flex-1 font-serif text-[1.35rem] font-semibold text-paper">
            Ajustes de la partida
          </h2>
          <RoundButton label="Cerrar ajustes" onClick={onClose}>
            <Icon name="close" />
          </RoundButton>
        </div>

        <section aria-labelledby="grupo-gear-players" className="flex flex-col gap-2">
          <h3 id="grupo-gear-players" className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-fog">
            Jugadores
          </h3>
          <p className="px-1 text-xs leading-snug text-fog">
            {state.mode === "equipos"
              ? "Toca un nombre para darle el turno. Los puntos son del equipo."
              : "Toca un nombre para darle el turno o corrige sus puntos."}
          </p>
          <ul className="flex flex-col gap-1.5">
            {state.players.map((player, index) => {
              const on = index === state.turn;
              const points = player.team ? (state.teams.find((team) => team.id === player.team)?.points ?? 0) : player.points;
              const owner = player.team ? `al equipo ${GRUPO_TEAM_NAMES[player.team]}` : `a ${player.name}`;
              return (
                <li
                  key={player.id}
                  className={cn("flex min-h-14 items-center gap-2 rounded-2xl border bg-surface py-1.5 pl-2 pr-1.5", on ? "border-accent/60" : "border-line")}
                  data-grupo="ajuste-jugador"
                >
                  <button
                    type="button"
                    disabled={on || state.phase === "reveal" || !playing}
                    onClick={() => act({ type: "give-turn", playerId: player.id })}
                    className={cn("flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1 text-left disabled:cursor-default", focusRing)}
                    aria-label={on ? `${player.name}, su turno` : `Darle el turno a ${player.name}`}
                  >
                    <Avatar index={index} name={player.name} className="size-9 text-[15px]" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-[15px] font-semibold text-paper">{player.name}</span>
                      {on ? (
                        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">Su turno</span>
                      ) : player.team ? (
                        <span className={cn("text-[11px] font-semibold uppercase tracking-[0.12em]", TEAM_TEXT[player.team])}>
                          {GRUPO_TEAM_NAMES[player.team]}
                        </span>
                      ) : null}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Quitarle ${GRUPO_ADJUST} puntos ${owner}`}
                    onClick={() =>
                      act(
                        {
                          type: "adjust",
                          playerId: player.id,
                          delta: -GRUPO_ADJUST,
                        },
                        false,
                      )
                    }
                    className={cn("grid size-11 place-items-center rounded-full border border-line text-paper", focusRing)}
                  >
                    <Icon name="minus" className="size-4" />
                  </button>
                  <b className="w-9 text-center font-serif text-lg tabular-nums text-paper">{points}</b>
                  <button
                    type="button"
                    aria-label={`Darle ${GRUPO_ADJUST} puntos ${owner}`}
                    onClick={() =>
                      act(
                        {
                          type: "adjust",
                          playerId: player.id,
                          delta: GRUPO_ADJUST,
                        },
                        false,
                      )
                    }
                    className={cn("grid size-11 place-items-center rounded-full border border-line text-paper", focusRing)}
                  >
                    <Icon name="plus" className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Quitar a ${player.name} de la partida`}
                    disabled={state.players.length <= 1 || state.phase === "reveal" || (player.team != null && teamMembers(state, player.team).length <= 1)}
                    onClick={() => act({ type: "remove-player", playerId: player.id }, false)}
                    className={cn("grid size-11 place-items-center rounded-full text-fog hover:text-danger disabled:opacity-30", focusRing)}
                  >
                    <Icon name="close" className="size-4" />
                  </button>
                </li>
              );
            })}
          </ul>
          {state.players.length < GRUPO_MAX_PLAYERS && playing ? (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!draft.trim()) return;
                act({ type: "add-player", name: draft }, false);
                setDraft("");
              }}
            >
              <label htmlFor="grupo-gear-nombre" className="sr-only">
                Nombre de quien se suma
              </label>
              <input
                id="grupo-gear-nombre"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Alguien más se suma"
                autoComplete="off"
                className="min-h-12 min-w-0 flex-1 rounded-2xl border border-line bg-[#0b0e11] px-3.5 text-base text-paper placeholder:text-fog focus:border-accent/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className={cn(
                  "flex min-h-12 shrink-0 items-center gap-1.5 rounded-2xl border border-line bg-surface px-3.5 text-sm font-semibold text-paper disabled:opacity-50",
                  focusRing,
                )}
              >
                <Icon name="plus" className="size-4" />
                Agregar
              </button>
            </form>
          ) : null}
        </section>

        {playing ? (
          <section aria-labelledby="grupo-gear-game" className="flex flex-col gap-2">
            <h3 id="grupo-gear-game" className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-fog">
              Partida
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={!canUndo} onClick={() => act({ type: "undo" })} className={cn("grupo-gear-action", focusRing)}>
                <Icon name="undo" />
                <span>Deshacer</span>
                <small>{canUndo ? "La última respuesta" : "Nada por deshacer"}</small>
              </button>
              <button type="button" onClick={() => act({ type: "skip-category" })} className={cn("grupo-gear-action", focusRing)}>
                <Icon name="skip" />
                <span>Otra categoría</span>
                <small>El turno se queda</small>
              </button>
            </div>
          </section>
        ) : null}

        <section aria-labelledby="grupo-gear-timer" className="flex flex-col gap-2">
          <h3 id="grupo-gear-timer" className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-fog">
            Tiempo por jugada
          </h3>
          <Segmented
            label="Tiempo por jugada"
            value={String(state.timer)}
            options={GRUPO_TIMER_OPTIONS.map((seconds) => ({ value: String(seconds), label: seconds === 0 ? "Sin tiempo" : `${seconds} s` }))}
            onChange={(value) => dispatch({ type: "timer", seconds: Number(value) })}
          />
        </section>

        <Switch on={state.sound} onChange={(on) => dispatch({ type: "sound", on })} hint="Se oye por la tele si la compartes con sonido">
          Sonido: {state.sound ? "sí" : "no"}
        </Switch>

        <div className="flex-1" />

        {confirming ? (
          <div role="alertdialog" aria-labelledby="grupo-confirm" className="flex flex-col gap-3 rounded-2xl border border-line bg-[#12161a] p-4">
            <p id="grupo-confirm" className="text-[15px] leading-snug text-paper">
              {confirming === "restart"
                ? "¿Reiniciar? Los puntos vuelven a cero; el grupo se queda y no se repiten películas."
                : "¿Terminar ahora y ver el podio?"}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirming(null)}
                className={cn("min-h-12 rounded-2xl border border-line bg-surface text-sm font-semibold text-paper", focusRing)}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => act({ type: confirming === "restart" ? "restart" : "finish" })}
                className={cn(
                  "min-h-12 rounded-2xl text-sm font-semibold",
                  confirming === "restart" ? "bg-danger-well text-danger" : "bg-accent text-[#2a1206]",
                  focusRing,
                )}
              >
                {confirming === "restart" ? "Reiniciar" : "Terminar"}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {playing ? (
              <button
                type="button"
                onClick={() => setConfirming("finish")}
                className={cn("flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent text-[15px] font-semibold text-[#2a1206]", focusRing)}
              >
                <Icon name="flag" className="size-[18px]" />
                Terminar y ver el podio
              </button>
            ) : null}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirming("restart")}
                className={cn(
                  "flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-sm font-semibold text-paper",
                  focusRing,
                )}
              >
                <Icon name="restart" className="size-4" />
                Reiniciar
              </button>
              <Link
                href={JUEGOS_PATH}
                className={cn(
                  "flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-sm font-semibold text-paper",
                  focusRing,
                )}
              >
                Salir
              </Link>
            </div>
            <p className="px-1 text-center text-xs text-fog">Si sales, la partida se guarda en este aparato.</p>
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// The table
// ---------------------------------------------------------------------------

export const GrupoTable = ({ state, dispatch }: { state: GrupoState; dispatch: Dispatch<GrupoAction> }) => {
  const reduced = usePrefersReducedMotion();
  const [gear, setGear] = useState(false);
  /** The last 3 s of the play clock: the pot beats and the turn's light turns red (FIL-I74-3). */
  const [clockUrgent, setClockUrgent] = useState(false);
  /** The answer that happened on this screen (a restored reveal does not count up again). */
  const [liveAnswer, setLiveAnswer] = useState<string | null>(null);
  const pair = currentPair(state);
  const category = GRUPO_CATEGORIES[currentCategory(state)];
  const player = state.players[state.turn];
  const team = player?.team ?? null;
  const potMode = playsForPot(state.mode);
  const revealing = state.phase === "reveal" && pair != null;
  const answerKey = revealing ? `${state.id}:${pair[1].id}:${state.last?.timedOut ? "timeout" : state.last?.guess}` : null;
  const counting = revealing && !reduced && liveAnswer === answerKey;

  const count = useCountUp(pair?.[1].value ?? 0, counting ? answerKey : null, () => {
    if (state.sound) playGrupoSound("tick");
  });
  const settled = revealing && count.done;
  const last = state.last;

  // The hit / miss sound once the number lands; hits climb a semitone each in a pot.
  const announced = useRef<string | null>(null);
  useEffect(() => {
    if (!settled || !answerKey || announced.current === answerKey || liveAnswer !== answerKey) return;
    announced.current = answerKey;
    if (!state.sound) return;
    if (last?.steal && last.ok) playGrupoSound("steal");
    else playGrupoSound(last?.ok ? "hit" : "miss", last?.streak ?? 1);
  }, [settled, answerKey, liveAnswer, state.sound, last]);

  // The category card's and the steal's sounds.
  const cueKey =
    state.phase === "intro" ? `c:${state.round}:${state.categoryIndex}` : state.phase === "turn" && state.steal > 0 ? `s:${state.step}:${state.turn}` : null;
  const cued = useRef<string | null>(null);
  useEffect(() => {
    if (!cueKey || cued.current === cueKey) return;
    if (cued.current !== null && state.sound) playGrupoSound(cueKey.startsWith("s") ? "steal" : "category");
    cued.current = cueKey;
  }, [cueKey, state.sound]);

  const answer = (guess: GrupoGuess) => {
    if (state.phase !== "ask" || !pair) return;
    setLiveAnswer(`${state.id}:${pair[1].id}:${guess}`);
    dispatch({ type: "answer", guess });
  };

  /** The clock reached zero: a miss. The reducer ignores it if an answer already landed. */
  const timeUp = () => {
    if (state.phase !== "ask" || !pair || state.timer <= 0) return;
    setLiveAnswer(`${state.id}:${pair[1].id}:timeout`);
    dispatch({ type: "timeout" });
  };

  const canBank = settled && potMode && last?.ok === true && !last.steal;

  const next = () => {
    if (state.phase === "reveal" && settled) dispatch({ type: "next" });
  };
  const bank = () => {
    if (!canBank) return;
    if (state.sound) playGrupoSound("bank");
    dispatch({ type: "bank" });
  };

  // A laptop host can play from the keyboard: ← ↓ lower, → ↑ higher, Enter / space next («Sigo»).
  useEffect(() => {
    if (gear) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey || event.altKey) return;
      if (state.phase === "ask" && (event.key === "ArrowLeft" || event.key === "ArrowDown")) answer("lower");
      else if (state.phase === "ask" && (event.key === "ArrowRight" || event.key === "ArrowUp")) answer("higher");
      else if (state.phase === "reveal" && (event.key === "Enter" || event.key === " ") && event.target === document.body) {
        event.preventDefault();
        next();
      } else return;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // The next hidden poster loads while this pair is on screen.
  const upcoming = nextHidden(state);
  const posterPath = upcoming?.posterPath ?? null;
  const person = upcoming?.person;
  useEffect(() => {
    const src = tmdbPosterUrl(cardImage({ posterPath, person }), "w500");
    if (!src) return;
    const image = new Image();
    image.src = src;
  }, [posterPath, person]);

  const ok = last?.ok;
  const rightTone = state.phase === "ask" ? "hidden" : !settled ? "counting" : ok ? "ok" : "no";
  const rightShown = state.phase === "ask" || !pair ? null : category.format(counting && !count.done ? Math.round(count.value * 10) / 10 : pair[1].value);

  // «+N» on the scoreboard: a «Clásico» hit, a steal, or a pot just banked.
  const plus = (() => {
    if (settled && ok && last && (!potMode || last.steal)) {
      const scorer = state.players.find((each) => each.id === last.playerId);
      return scorer ? { id: scorer.team ?? scorer.id, points: last.worth } : null;
    }
    if (state.phase === "turn" && state.recap?.kind === "banked") {
      const scorer = state.players.find((each) => each.id === state.recap?.playerId);
      return scorer ? { id: scorer.team ?? scorer.id, points: state.recap.points } : null;
    }
    return null;
  })();

  const style = {
    "--l": ambientOf(pair?.[0], "rgb(255 122 69 / .22)"),
    "--r": ambientOf(pair?.[1], "rgb(143 180 255 / .18)"),
  } as CSSProperties;

  const rounds = GRUPO_LENGTHS[state.length];
  const roundLabel = rounds === 1 ? null : `Vuelta ${state.round}${rounds ? ` de ${rounds}` : ""}${rounds && state.round >= rounds ? " · última" : ""}`;
  const chips = [
    ...(state.phase === "intro" ? [] : [category.label, `Película ${Math.min(state.step + 1, GRUPO_STEPS_PER_CATEGORY)} de ${GRUPO_STEPS_PER_CATEGORY}`]),
    ...(roundLabel ? [roundLabel] : []),
  ];

  const teamName = team ? GRUPO_TEAM_NAMES[team] : null;
  const guessWord = last?.guess ? (last.guess === "higher" ? category.higher : category.lower).toLowerCase() : "";
  /** «Dijo «más»» or, when the clock ran out, «Se acabó el tiempo». */
  const saidLabel = last?.timedOut ? "Se acabó el tiempo" : `Dijo «${guessWord}»`;
  const worth = nextWorth(state);
  /** Time ran out: the pot falls to 0, in red (FIL-I74-3). */
  const timeOutOrb = <Orb value={0} label="se acabó el tiempo" tone="out" popKey={answerKey ?? undefined} />;

  /** The middle column, top to bottom: who, the pot, a line on the stakes, the question, the keys. */
  const center = (() => {
    if (!pair || !player) return null;
    const keys = (
      <div className="grupo-keys">
        <button type="button" onClick={() => answer("lower")} className={cn("grupo-key", focusRing)} data-grupo-key="lower">
          <Icon name="down" className="size-[1.1em]" />
          {category.lower}
        </button>
        <button type="button" onClick={() => answer("higher")} className={cn("grupo-key grupo-key--hi", focusRing)} data-grupo-key="higher">
          <Icon name="up" className="size-[1.1em]" />
          {category.higher}
        </button>
      </div>
    );

    if (state.phase === "ask") {
      const stealing = state.steal > 0;
      const clock =
        state.timer > 0 ? (
          <PotClock
            seconds={state.timer}
            resetKey={`${state.id}:${pair[0].id}:${pair[1].id}`}
            paused={gear}
            onTick={state.sound ? () => playGrupoSound("countdown") : undefined}
            onDone={timeUp}
            onUrgent={setClockUrgent}
          />
        ) : null;
      const label = stealing ? "Capitán del robo" : team ? "Capitán, toca" : "Le toca a";
      return {
        who: (
          <Who
            state={state}
            label={stealing ? <>¡Robo de {teamName}!</> : team ? <span className={TEAM_TEXT[team]}>Equipo {teamName}</span> : label}
            name={player.name}
            tone={stealing ? "steal" : undefined}
            mates
          />
        ),
        orb: stealing ? (
          <Orb value={state.steal} label="en juego" tone="steal" clock={clock} />
        ) : potMode ? (
          <Orb value={state.turnPoints} label="en el bote" tone="pot" clock={clock} />
        ) : (
          <Orb value={player.streak} label="racha" tone="streak" clock={clock} />
        ),
        line: stealing ? (
          <>
            Una sola respuesta: si aciertan, {thePoints(state.steal)} {state.steal === 1 ? "es" : "son"} de {teamName}.
          </>
        ) : potMode ? (
          <>
            Este acierto vale <b>+{worth}</b>
            {state.turnPoints > 0 ? (team ? ` · si fallan, ${GRUPO_TEAM_NAMES[otherTeamOf(team)]} puede robarlo` : " · fallar pierde el bote") : ""}
          </>
        ) : (
          <>
            Cada acierto vale <b>+{worth}</b> y sigues
          </>
        ),
        question: category.ask,
        actions: keys,
      };
    }

    // The reveal.
    if (!settled || !last) {
      return {
        who: <Who state={state} label={saidLabel} name="…" />,
        orb: last?.timedOut ? (
          timeOutOrb
        ) : last?.steal ? (
          <Orb value={state.steal} label="en juego" tone="steal" />
        ) : potMode ? (
          <Orb value={state.undo?.turnPoints ?? state.turnPoints} label="en el bote" tone="pot" />
        ) : (
          <Orb value={state.undo?.players[state.turn]?.streak ?? 0} label="racha" tone="streak" />
        ),
        line: <>Veamos…</>,
        question: null,
        actions: (
          <button type="button" disabled className={cn("grupo-next", focusRing)}>
            Revelando…
          </button>
        ),
      };
    }

    const nextButton = (
      <button type="button" onClick={next} className={cn("grupo-next", focusRing)} data-grupo="siguiente">
        {nextLabel(state)}
      </button>
    );

    if (last.steal) {
      return {
        who: (
          <Who
            state={state}
            label={last.ok ? "Robo logrado" : saidLabel}
            name={last.ok ? `¡${teamName} se roba ${last.worth}!` : "Robo fallido"}
            tone={last.ok ? "ok" : "no"}
          />
        ),
        orb: last.timedOut ? (
          timeOutOrb
        ) : (
          <Orb
            value={last.ok ? last.worth : 0}
            label={last.ok ? `para ${teamName}` : "nadie se lo lleva"}
            tone={last.ok ? "won" : "lost"}
            popKey={last.ok ? `${answerKey}` : undefined}
          />
        ),
        line: <>Ahora {teamName} juega su turno, con bote vacío.</>,
        question: null,
        actions: nextButton,
      };
    }

    if (ok && potMode) {
      const following = (player.streak ?? 0) + 1;
      return {
        who: <Who state={state} label="Acertaste" name={`¡Bien, ${player.name}!`} tone="ok" />,
        orb: <Orb value={state.turnPoints} label="en el bote" tone="pot" badge={`+${last.worth}`} popKey={`${answerKey}`} />,
        line: (
          <>
            El siguiente vale <b>+{following}</b> ·{" "}
            {team ? `si fallan, ${GRUPO_TEAM_NAMES[otherTeamOf(team)]} puede robar ${thePoints(state.turnPoints)}` : `si fallas, pierdes ${thePoints(state.turnPoints)}`}
          </>
        ),
        question: team ? "¿Se plantan o siguen?" : "¿Te plantas o sigues?",
        actions: (
          <div className="grupo-keys">
            <button type="button" onClick={bank} className={cn("grupo-key grupo-key--gold", focusRing)} data-grupo="plantarse">
              <span className="grupo-key-two">
                {team ? "Nos plantamos" : "Me planto"}
                <small>
                  {teamName ?? player.name} suma {state.turnPoints}
                </small>
              </span>
            </button>
            <button type="button" onClick={next} className={cn("grupo-key grupo-key--hi", focusRing)} data-grupo="seguir">
              <span className="grupo-key-two">
                {team ? "Seguimos" : "Sigo"}
                <small>por {following} más</small>
              </span>
            </button>
          </div>
        ),
      };
    }

    if (ok) {
      return {
        who: <Who state={state} label="Acertaste" name={`¡Bien, ${player.name}!`} tone="ok" />,
        orb: <Orb value={player.streak} label="racha" tone="streak" badge={`+${last.worth}`} popKey={`${answerKey}`} />,
        line: <>{state.players.length === 1 ? "Sigue la partida." : "Sigues tú."}</>,
        question: null,
        actions: nextButton,
      };
    }

    const pot = last.turnPoints;
    const lostPot = potMode && pot > 0;
    return {
      who: <Who state={state} label={saidLabel} name={lostPot ? "Se cae el bote" : last.timedOut ? `Sin respuesta, ${player.name}` : `No era, ${player.name}`} tone="no" />,
      orb: last.timedOut ? (
        timeOutOrb
      ) : lostPot ? (
        <Orb value={pot} label={team ? "en juego" : "se pierden"} tone="lost" />
      ) : potMode ? (
        <Orb value={0} label="en el bote" tone="pot" />
      ) : (
        <Orb value={last.streak} label="racha" tone="streak" />
      ),
      line:
        team && pot > 0 ? (
          <>
            {GRUPO_TEAM_NAMES[otherTeamOf(team)]} puede robarse {thePoints(pot)}.
          </>
        ) : lostPot ? (
          <>{player.name} pierde lo del bote; sus puntos guardados siguen.</>
        ) : !potMode && last.streak > 0 ? (
          <>Cierra con racha de {last.streak}.</>
        ) : (
          <>Pasa el turno.</>
        ),
      question: null,
      actions: nextButton,
    };
  })();

  return (
    <div className={cn("grupo-table", `grupo-table--${state.mode}`)} style={style}
      data-grupo="mesa"
      data-phase={state.phase}
      data-mode={state.mode}
      data-clock={clockUrgent && state.phase === "ask" ? "urgent" : undefined}
    >
      <div className="grupo-amb" aria-hidden="true" />
      <header className="grupo-top">
        <div className="grupo-brand">
          <ul className="grupo-chips" aria-label="Dónde va la partida">
            {chips.map((chip) => (
              <li key={chip} className="grupo-chip grupo-chip--on">
                {chip}
              </li>
            ))}
          </ul>
          <h1 className="grupo-title">Mayor o menor</h1>
        </div>
        <Scoreboard state={state} plus={plus} />
        <RoundButton label="Ajustes de la partida" onClick={() => setGear(true)} className="grupo-gear-button">
          <Icon name="gear" className="size-[1.35em]" />
        </RoundButton>
      </header>

      {state.phase === "intro" ? (
        <CategoryCard
          state={state}
          onBegin={() => dispatch({ type: "begin" })}
          preload={(state.decks[currentCategory(state)] ?? []).slice(
            state.cursor[currentCategory(state)] ?? 0,
            (state.cursor[currentCategory(state)] ?? 0) + 3,
          )}
        />
      ) : state.phase === "turn" ? (
        <Handoff state={state} onStart={() => dispatch({ type: "start-turn" })} />
      ) : pair && center ? (
        <main className="grupo-stage" style={{ "--grupo-chars": category.widest.length } as CSSProperties}>
          <FilmSide film={pair[0]} side="left" caption={category.caption} shown={category.format(pair[0].value)} tone="shown" delta={null} year={visibleYear(currentCategory(state), pair[0].year, true)} />
          <section className="grupo-center" aria-live="polite">
            {center.who}
            {center.orb}
            <p className="grupo-line">{center.line}</p>
            <div className="grupo-center-gap" />
            {center.question ? <p className="grupo-q">{center.question}</p> : null}
            {center.actions}
          </section>
          <FilmSide
            film={pair[1]}
            side="right"
            caption={category.caption}
            shown={rightShown}
            tone={rightTone}
            delta={settled ? category.difference(pair[0].value, pair[1].value) : null}
            live={state.phase === "ask"}
            year={visibleYear(currentCategory(state), pair[1].year, state.phase !== "ask")}
          />
        </main>
      ) : null}

      {gear ? <GearSheet state={state} dispatch={dispatch} onClose={() => setGear(false)} /> : null}
    </div>
  );
};
