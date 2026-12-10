"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type Dispatch } from "react";
import { PosterImage } from "@/components/PosterImage";
import { Avatar, Icon, RoundButton, Switch } from "@/components/juegos/grupo/GrupoParts";
import { cn } from "@/lib/cn";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import {
  currentCategory,
  currentPair,
  GRUPO_ADJUST,
  GRUPO_CATEGORIES,
  GRUPO_LENGTHS,
  GRUPO_MAX_PLAYERS,
  GRUPO_POINTS_PER_HIT,
  GRUPO_STEPS_PER_CATEGORY,
  nextHidden,
  type GrupoAction,
  type GrupoFilm,
  type GrupoGuess,
  type GrupoState,
} from "@/lib/juegos/grupo/core";
import { playGrupoSound } from "@/lib/juegos/grupo/sound";
import { usePrefersReducedMotion } from "@/lib/motion";
import { tmdbPosterUrl } from "@/lib/tmdb-images";
import { focusRing } from "@/lib/ui";

/**
 * The shared screen (FIL-I70-4, boards Main, T-2 … T-5 and V-1): the duel, the category card and
 * the gear. Landscape (a TV) puts the two films side by side; portrait (a phone held up) stacks
 * them. Sizes follow the screen (`--u`, see `.grupo-screen`). The hidden number is only in the
 * deck: nothing on screen, gear included, shows it before the answer.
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

const ambientOf = (film: GrupoFilm | undefined, fallback: string) => (film?.posterAmbient ? `rgb(${film.posterAmbient} / .34)` : fallback);

/** Characters in the title's longest word: a title shrinks to fit it rather than split it. */
const longestWord = (name: string) => Math.max(1, ...name.split(/\s+/).map((word) => word.length));

const FilmCard = ({
  film,
  side,
  caption,
  shown,
  tone,
  delta,
  widest,
  priority,
}: {
  film: GrupoFilm;
  side: "left" | "right";
  caption: string;
  /** The number on screen, already formatted; null keeps the «?». */
  shown: string | null;
  tone: "shown" | "hidden" | "counting" | "ok" | "no";
  delta: string | null;
  /** The category's widest value, in characters: the value's size follows it, never the value itself. */
  widest: number;
  priority?: boolean;
}) => (
  <article
    className={cn(
      "grupo-card",
      side === "right" && "grupo-card--right",
      tone === "ok" && "border-success/70",
      tone === "no" && "border-danger/70",
    )}
    data-grupo-card={side}
    data-tone={tone}
  >
    <div className="grupo-poster">
      <PosterImage name={film.name} posterPath={film.posterPath} priority={priority} tmdbSize="w500" sizes="(orientation: landscape) 34vh, 40vw" ratio="fill" />
    </div>
    <div
      className="grupo-card-text"
      style={{ "--grupo-word": longestWord(film.name), "--grupo-chars": widest } as CSSProperties}
    >
      <div className="flex min-w-0 flex-col gap-[0.4em]">
        <h2 className="grupo-film-name">{film.name}</h2>
        {film.year ? <span className="grupo-film-year">{film.year}</span> : null}
      </div>
      <div className="flex-1" />
      <div className="flex min-w-0 flex-col gap-[0.35em]">
        <span className="grupo-caption">{caption}</span>
        <span
          className={cn(
            "grupo-value",
            tone === "shown" && "text-star",
            tone === "hidden" && "text-[#59626c]",
            tone === "counting" && "text-paper",
            tone === "ok" && "text-success",
            tone === "no" && "text-danger",
          )}
          data-grupo="valor"
        >
          {shown ?? "?"}
        </span>
        <span
          className={cn("grupo-delta", delta ? (tone === "ok" ? "bg-success-well text-success" : "bg-danger-well text-danger") : "invisible")}
          aria-hidden={delta ? undefined : true}
        >
          {delta ?? "·"}
        </span>
      </div>
    </div>
  </article>
);

const Scoreboard = ({ state, plusFor }: { state: GrupoState; plusFor: string | null }) => {
  const strip = useRef<HTMLOListElement>(null);
  const turnId = state.players[state.turn]?.id;
  useEffect(() => {
    const node = strip.current?.querySelector<HTMLElement>("[data-turn='true']");
    node?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [turnId]);
  return (
    <ol ref={strip} className="grupo-score" aria-label="Marcador">
      {state.players.map((player, index) => {
        const on = player.id === turnId;
        return (
          <li key={player.id} className={cn("grupo-pill", on && "grupo-pill--on")} data-turn={on ? "true" : undefined} aria-current={on ? "true" : undefined}>
            <Avatar index={index} name={player.name} className="grupo-pill-av" />
            <span className="grupo-pill-name">{player.name}</span>
            <b className="grupo-pill-pts">{player.points}</b>
            {plusFor === player.id ? (
              <span className="grupo-plus juego-plus-one" aria-hidden="true">
                +{GRUPO_POINTS_PER_HIT}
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
  return (
    <div className="grupo-intro" data-grupo="categoria">
      <div className="grupo-fan" aria-hidden="true">
        {preload.slice(0, 3).map((film, index) => (
          <span key={film.id} className={cn("grupo-fan-card", `grupo-fan-card--${index}`)}>
            <PosterImage name="" posterPath={film.posterPath} tmdbSize="w342" ratio="fill" sizes="20vh" />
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
        {player ? `Empieza ${player.name}` : "Empezar"}
      </button>
    </div>
  );
};

const turnLine = (state: GrupoState) => {
  const last = state.last;
  const player = state.players.find((each) => each.id === last?.playerId);
  if (!last || !player) return "";
  if (last.ok) return state.players.length === 1 ? "¡Acertaste! Sigues." : `¡Acertaste, ${player.name}! Sigues tú.`;
  if (state.players.length === 1) return "No era. Sigue la partida.";
  if (last.turnPoints === 0) return `No era, ${player.name}.`;
  return `${player.name} cierra con racha de ${last.streak} y +${last.turnPoints} en su turno.`;
};

const nextLabel = (state: GrupoState) => {
  const endsStint = state.step + 1 >= GRUPO_STEPS_PER_CATEGORY;
  const rounds = GRUPO_LENGTHS[state.length];
  const lastStint = state.categoryIndex === state.categories.length - 1 && rounds != null && state.round >= rounds;
  if (endsStint && lastStint) return "Ver el podio";
  if (endsStint) return "Siguiente categoría";
  if (state.last?.ok || state.players.length === 1) return "Siguiente película";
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
          <p className="px-1 text-xs leading-snug text-fog">Toca un nombre para darle el turno o corrige sus puntos.</p>
          <ul className="flex flex-col gap-1.5">
            {state.players.map((player, index) => {
              const on = index === state.turn;
              return (
                <li key={player.id} className={cn("flex min-h-14 items-center gap-2 rounded-2xl border bg-surface py-1.5 pl-2 pr-1.5", on ? "border-accent/60" : "border-line")} data-grupo="ajuste-jugador">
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
                      {on ? <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">Su turno</span> : null}
                    </span>
                  </button>
                  <button type="button" aria-label={`Quitarle ${GRUPO_ADJUST} puntos a ${player.name}`} onClick={() => act({ type: "adjust", playerId: player.id, delta: -GRUPO_ADJUST }, false)} className={cn("grid size-11 place-items-center rounded-full border border-line text-paper", focusRing)}>
                    <Icon name="minus" className="size-4" />
                  </button>
                  <b className="w-9 text-center font-serif text-lg tabular-nums text-paper">{player.points}</b>
                  <button type="button" aria-label={`Darle ${GRUPO_ADJUST} puntos a ${player.name}`} onClick={() => act({ type: "adjust", playerId: player.id, delta: GRUPO_ADJUST }, false)} className={cn("grid size-11 place-items-center rounded-full border border-line text-paper", focusRing)}>
                    <Icon name="plus" className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Quitar a ${player.name} de la partida`}
                    disabled={state.players.length <= 1 || state.phase === "reveal"}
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
              <button type="submit" disabled={!draft.trim()} className={cn("flex min-h-12 shrink-0 items-center gap-1.5 rounded-2xl border border-line bg-surface px-3.5 text-sm font-semibold text-paper disabled:opacity-50", focusRing)}>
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

        <Switch on={state.sound} onChange={(on) => dispatch({ type: "sound", on })} hint="Se oye por la tele si la compartes con sonido">
          Sonido: {state.sound ? "sí" : "no"}
        </Switch>

        <div className="flex-1" />

        {confirming ? (
          <div role="alertdialog" aria-labelledby="grupo-confirm" className="flex flex-col gap-3 rounded-2xl border border-line bg-[#12161a] p-4">
            <p id="grupo-confirm" className="text-[15px] leading-snug text-paper">
              {confirming === "restart" ? "¿Reiniciar? Los puntos vuelven a cero; el grupo se queda y no se repiten películas." : "¿Terminar ahora y ver el podio?"}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirming(null)} className={cn("min-h-12 rounded-2xl border border-line bg-surface text-sm font-semibold text-paper", focusRing)}>
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => act({ type: confirming === "restart" ? "restart" : "finish" })}
                className={cn("min-h-12 rounded-2xl text-sm font-semibold", confirming === "restart" ? "bg-danger-well text-danger" : "bg-accent text-[#2a1206]", focusRing)}
              >
                {confirming === "restart" ? "Reiniciar" : "Terminar"}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {playing ? (
              <button type="button" onClick={() => setConfirming("finish")} className={cn("flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent text-[15px] font-semibold text-[#2a1206]", focusRing)}>
                <Icon name="flag" className="size-[18px]" />
                Terminar y ver el podio
              </button>
            ) : null}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirming("restart")} className={cn("flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-sm font-semibold text-paper", focusRing)}>
                <Icon name="restart" className="size-4" />
                Reiniciar
              </button>
              <Link href={JUEGOS_PATH} className={cn("flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-sm font-semibold text-paper", focusRing)}>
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
  /** The answer that happened on this screen (a restored reveal does not count up again). */
  const [liveAnswer, setLiveAnswer] = useState<string | null>(null);
  const pair = currentPair(state);
  const category = GRUPO_CATEGORIES[currentCategory(state)];
  const player = state.players[state.turn];
  const revealing = state.phase === "reveal" && pair != null;
  const answerKey = revealing ? `${state.id}:${pair[1].id}:${state.last?.guess}` : null;
  const counting = revealing && !reduced && liveAnswer === answerKey;

  const sound = (name: Parameters<typeof playGrupoSound>[0]) => {
    if (state.sound) playGrupoSound(name);
  };

  const count = useCountUp(pair?.[1].value ?? 0, counting ? answerKey : null, () => sound("tick"));
  const settled = revealing && count.done;

  // The hit / miss sound once the number lands.
  const announced = useRef<string | null>(null);
  useEffect(() => {
    if (!settled || !answerKey || announced.current === answerKey || liveAnswer !== answerKey) return;
    announced.current = answerKey;
    if (state.sound) playGrupoSound(state.last?.ok ? "hit" : "miss");
  }, [settled, answerKey, liveAnswer, state.sound, state.last?.ok]);

  // The category card's sound.
  const introKey = state.phase === "intro" ? `${state.round}:${state.categoryIndex}` : null;
  const introSounded = useRef<string | null>(null);
  useEffect(() => {
    if (!introKey || introSounded.current === introKey) return;
    if (introSounded.current !== null && state.sound) playGrupoSound("category");
    introSounded.current = introKey;
  }, [introKey, state.sound]);

  const answer = (guess: GrupoGuess) => {
    if (state.phase !== "ask" || !pair) return;
    setLiveAnswer(`${state.id}:${pair[1].id}:${guess}`);
    dispatch({ type: "answer", guess });
  };

  const next = () => {
    if (state.phase === "reveal" && settled) dispatch({ type: "next" });
  };

  // A laptop host can play from the keyboard: ← ↓ lower, → ↑ higher, Enter / space next.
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
  useEffect(() => {
    const src = tmdbPosterUrl(upcoming?.posterPath ?? null, "w500");
    if (!src) return;
    const image = new Image();
    image.src = src;
  }, [upcoming?.posterPath]);

  const ok = state.last?.ok;
  const rightTone = state.phase === "ask" ? "hidden" : !settled ? "counting" : ok ? "ok" : "no";
  const rightShown = state.phase === "ask" || !pair ? null : category.format(counting && !count.done ? Math.round(count.value * 10) / 10 : pair[1].value);
  const plusFor = settled && ok ? (state.last?.playerId ?? null) : null;
  const streak = player?.streak ?? 0;
  const medal = settled ? (ok ? "up" : "down") : "normal";
  const medalValue = settled && !ok ? (state.last?.streak ?? 0) : streak;
  const style = {
    "--l": ambientOf(pair?.[0], "rgb(255 122 69 / .24)"),
    "--r": ambientOf(pair?.[1], "rgb(143 180 255 / .2)"),
  } as CSSProperties;

  const rounds = GRUPO_LENGTHS[state.length];
  const eyebrow = `${category.label} · película ${Math.min(state.step + 1, GRUPO_STEPS_PER_CATEGORY)} de ${GRUPO_STEPS_PER_CATEGORY}${rounds === 1 ? "" : ` · vuelta ${state.round}`}`;

  return (
    <div className="grupo-table" style={style} data-grupo="mesa" data-phase={state.phase}>
      <div className="grupo-amb" aria-hidden="true" />
      <header className="grupo-top">
        <div className="min-w-0 flex-1">
          <p className="grupo-eyebrow">{state.phase === "intro" ? `Vuelta ${state.round}` : eyebrow}</p>
          <h1 className="grupo-title">Mayor o menor</h1>
        </div>
        <RoundButton label="Ajustes de la partida" onClick={() => setGear(true)} className="grupo-gear-button">
          <Icon name="gear" className="size-[1.35em]" />
        </RoundButton>
      </header>

      <Scoreboard state={state} plusFor={plusFor} />

      {state.phase === "intro" ? (
        <CategoryCard
          state={state}
          onBegin={() => dispatch({ type: "begin" })}
          preload={(state.decks[currentCategory(state)] ?? []).slice(state.cursor[currentCategory(state)] ?? 0, (state.cursor[currentCategory(state)] ?? 0) + 3)}
        />
      ) : pair ? (
        <>
          <div className="grupo-arena">
            <FilmCard film={pair[0]} side="left" caption={category.caption} shown={category.format(pair[0].value)} tone="shown" delta={null} widest={category.widest.length} priority />
            <div className={cn("grupo-medal", medal === "up" && "border-star", medal === "down" && "border-danger")} data-state={medal} aria-live="polite" aria-label={`Racha: ${medalValue}`}>
              <b key={medal === "up" ? `up-${medalValue}` : medalValue} className={cn(medal === "down" ? "text-danger" : "text-star", medal === "up" && "juego-medallion-pop")}>
                {medalValue}
              </b>
              <span>racha</span>
            </div>
            <FilmCard
              film={pair[1]}
              side="right"
              caption={category.caption}
              shown={rightShown}
              tone={rightTone}
              delta={settled ? category.difference(pair[0].value, pair[1].value) : null}
              widest={category.widest.length}
              priority
            />
          </div>

          <footer className="grupo-ask">
            {state.phase === "ask" ? (
              <>
                <div className="grupo-who">
                  {player ? <Avatar index={state.turn} name={player.name} className="grupo-who-av" /> : null}
                  <p className="grupo-q">
                    {player ? `${player.name}, ` : ""}
                    {(() => {
                      const text = category.question(pair[0].name, pair[1].name);
                      const at = text.indexOf(pair[1].name);
                      return at < 0 ? (
                        text
                      ) : (
                        <>
                          {text.slice(0, at)}
                          <em>{pair[1].name}</em>
                          {text.slice(at + pair[1].name.length)}
                        </>
                      );
                    })()}
                    {streak > 0 ? <span className="grupo-q-sub grupo-portrait-only">Lleva racha de {streak}</span> : null}
                  </p>
                </div>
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
              </>
            ) : (
              <>
                <div className="grupo-who" aria-live="polite">
                  {settled ? (
                    <p className={cn("grupo-q", ok ? "text-success" : "text-paper")}>
                      {turnLine(state)}
                      <span className="grupo-q-sub">Dijo {state.last?.guess === "higher" ? category.higher.toLowerCase() : category.lower.toLowerCase()}.</span>
                    </p>
                  ) : (
                    <p className="grupo-q text-fog">…</p>
                  )}
                </div>
                <button type="button" disabled={!settled} onClick={next} className={cn("grupo-next", focusRing)} data-grupo="siguiente">
                  {nextLabel(state)}
                </button>
              </>
            )}
          </footer>
        </>
      ) : null}

      {gear ? <GearSheet state={state} dispatch={dispatch} onClose={() => setGear(false)} /> : null}
    </div>
  );
};
