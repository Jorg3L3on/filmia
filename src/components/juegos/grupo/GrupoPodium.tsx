"use client";

import { useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import { saveGrupoFilm } from "@/app/extras/mayor-o-menor/grupo/actions";
import { PosterImage } from "@/components/PosterImage";
import type { Forma } from "@/components/juegos/grupo/forma";
import { Cara, colorOf, EQUIPO } from "@/components/juegos/grupo/GrupoMarcador";
import { Cartel } from "@/components/juegos/grupo/GrupoTurno";
import { Elenco } from "@/components/juegos/monstruitos/Monstruito";
import { Ic } from "@/components/juegos/piezas/Ic";
import { cabe, Confeti, u } from "@/components/juegos/piezas/Piezas";
import { answerOr } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import {
  critterOf,
  filmsOfTheNight,
  GRUPO_CATEGORIES,
  GRUPO_TEAM_NAMES,
  podium,
  seatOf,
  sharedFirstLine,
  teamPodium,
  type GrupoFilm,
  type GrupoState,
  type GrupoTeamId,
} from "@/lib/juegos/grupo/core";
import { nocheOf, premiosOf } from "@/lib/juegos/grupo/mesa";
import { calla, suena, type SuenaArgs } from "@/lib/juegos/sonidos";
import { usePrefersReducedMotion } from "@/lib/motion";
import { showActionError } from "@/lib/toast-alerts";

/**
 * The end of the night (FIL-I96): a dark stage and «Descubrir». Third place, second, a drum roll and
 * whoever wins, each with their monstruito. Then «Así se ganó»: everyone's points along the partida,
 * the awards and the films that came up (each one to Quiero ver).
 */

/** 0 the dark stage · 1 third place · 2 second · 3 the winner · 4 everything. */
type Paso = 0 | 0.5 | 1 | 2 | 3 | 4;

type Escalon = { id: string; name: string; points: number; rank: number; members: number[]; color: string; tinta: string; hondo: string };

const PEDESTAL = { tele: [150, 104, 78], tel: [150, 108, 84], acostado: [84, 60, 46] } as const;
const BUSTO = { tele: [290, 216, 196], tel: [142, 116, 110], acostado: [128, 100, 92] } as const;

const useEscalones = (state: GrupoState): { steps: Escalon[]; rest: Escalon[]; title: string; line: string | null; scored: boolean } => {
  const indexOf = (id: string) => state.players.findIndex((player) => player.id === id);
  if (state.mode === "equipos") {
    const teams = teamPodium(state);
    const tie = teams[0]!.points === teams[1]!.points;
    const scored = teams[0]!.points > 0;
    return {
      steps: teams.map((team) => ({ id: team.id, name: team.name, points: team.points, rank: tie ? 1 : team.rank, members: team.members.map((member) => indexOf(member.id)), ...EQUIPO[team.id] })),
      rest: [],
      title: !scored ? "Nadie sumó esta vez" : tie ? `Empate a ${teams[0]!.points}` : `Gana ${teams[0]!.name}`,
      line: null,
      scored,
    };
  }
  const ranked = podium(state.players);
  const all = ranked.map((player) => ({ id: player.id, name: player.name, points: player.points, rank: player.rank, members: [indexOf(player.id)], ...colorOf(state, indexOf(player.id)) }));
  const winner = ranked[0]!;
  const second = ranked[1];
  const scored = winner.points > 0;
  // Equal points and equal streak share the first place (FIL-76): no winner by list order.
  const shared = second != null && second.rank === winner.rank;
  return {
    steps: all.slice(0, 3),
    rest: all.slice(3),
    title: !scored ? "Nadie sumó esta vez" : shared ? `Empate a ${winner.points}` : `${winner.name} gana la noche`,
    line: scored && second?.points === winner.points ? (shared ? sharedFirstLine(winner.best) : `Empate a ${winner.points}: gana la racha más larga, de ${winner.best}.`) : null,
    scored,
  };
};

export const GrupoPodium = ({
  state,
  forma,
  fresh,
  onGear,
  onAgain,
  onNewGroup,
  starting,
}: {
  state: GrupoState;
  forma: Forma;
  /** The partida just ended on this screen: the reveal plays. A reloaded one shows the podium at once. */
  fresh: boolean;
  onGear: () => void;
  onAgain: () => void;
  onNewGroup: () => void;
  starting: boolean;
}) => {
  const reduced = usePrefersReducedMotion();
  const { steps, rest, title, line, scored } = useEscalones(state);
  const [paso, setPaso] = useState<Paso>(fresh && scored && !reduced ? 0 : 4);
  const [summary, setSummary] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      calla();
    },
    [],
  );
  const seatFor = (step: Escalon | undefined) => {
    const player = state.players[step?.members[0] ?? 0]!;
    return seatOf(state.players, player);
  };
  const son = (...args: SuenaArgs) => {
    if (state.sound) suena(...args);
  };

  const discover = () => {
    son("toque");
    let t = 0;
    const at = (ms: number, run: () => void) => timers.current.push(window.setTimeout(run, (t += ms)));
    setPaso(0.5);
    const third = steps[2];
    if (third && third.rank > 1)
      at(600, () => {
        setPaso(1);
        son("puesto", { l: 3, k: seatFor(third) });
      });
    const second = steps[1];
    if (second && second.rank > 1)
      at(third ? 1300 : 600, () => {
        setPaso(2);
        son("puesto", { l: 2, k: seatFor(second) });
      });
    at(1200, () => son("redoble", { d: 1.9 }));
    at(1900, () => calla());
    at(260, () => {
      setPaso(3);
      son("final", { k: seatFor(steps[0]) });
    });
    at(1500, () => setPaso(4));
  };

  const night = filmsOfTheNight(state);
  const revealed = paso >= 3;
  const wall = night.slice(0, 9);
  // 2.º – 1.º – 3.º, as on a real podium.
  const order = [steps[1], steps[0], steps[2]].filter((step) => step != null);
  const shown = (step: Escalon) => (step.rank === 1 ? revealed : step === steps[2] ? paso >= 1 : paso >= 2);
  const headline = revealed ? title : state.mode === "equipos" ? "¿Qué equipo ganó?" : "¿Quién ganó la noche?";
  const room = forma === "tele" ? [74, 860] : forma === "tel" ? [revealed ? 37 : 30, 300] : [38, 420];
  const teams = state.mode === "equipos";
  const size = (step: Escalon) => {
    const full = BUSTO[forma][step.rank - 1] ?? BUSTO[forma][2];
    const crew = step.members.length;
    // A team shares its step: overlapped, and in two rows from seven people on.
    return crew === 1 ? full : Math.min(full, (forma === "tele" ? 460 : forma === "tel" ? 172 : 296) / (0.72 * Math.min(crew, Math.ceil(crew / (crew > 6 ? 2 : 1))) + 0.28));
  };

  return (
    <div className="jg-final" data-grupo="podio" data-paso={paso}>
      <Elenco critters={state.players.map((each) => critterOf(state.players, each))} />
      {summary ? (
        <Resumen state={state} forma={forma} night={night} color={steps[0]!.color} onBack={() => setSummary(false)} onAgain={onAgain} onNewGroup={onNewGroup} starting={starting} />
      ) : (
        <main className="jg-podio">
          <div className="jg-podio-muro" aria-hidden="true">
            {wall.map((film) => (
              <Cartel key={film.id} film={film} sizes="(orientation: portrait) 34vw, 12vw" />
            ))}
          </div>
          <i className="jg-podio-tinte" aria-hidden="true" style={{ background: revealed && scored ? steps[0]!.hondo : "#1b2340" }} />
          <i className="jg-podio-vineta" aria-hidden="true" />
          <i className={cn("jg-foco jg-foco--izq", !revealed && "jg-barre")} aria-hidden="true" />
          <i className={cn("jg-foco jg-foco--der", !revealed && "jg-barre")} aria-hidden="true" />
          {revealed && scored ? <Confeti count={forma === "tele" ? 30 : 20} /> : null}
          <div className="jg-marquesina">
            <div>
              <h1 key={headline} className="jg-sf jg-estampa" aria-live="polite" style={cabe(headline, room[0]!, room[1]!, 0.5)}>
                {headline}
              </h1>
            </div>
            {revealed && line ? <p>{line}</p> : null}
          </div>
          <i className="jg-escenario" aria-hidden="true" />
          <ol className="jg-escalones" aria-label={teams ? "Podio por equipos" : "Podio"} data-equipos={teams ? "true" : undefined}>
            {order.map((step) => {
              const on = shown(step);
              return (
                <li key={step.id} data-visible={on ? "true" : undefined} data-rank={step.rank} data-grupo-team={teams ? step.id : undefined} aria-hidden={on ? undefined : true}>
                  <div className={cn("jg-escalon-gente", step.rank === 1 && scored && paso >= 3 && "jg-salta")} data-equipo={step.members.length > 1 ? "true" : undefined} data-filas={step.members.length > 6 ? "2" : "1"} style={{ "--cara": u(size(step)) } as CSSProperties}>
                    {step.members.map((member) => (
                      <Cara key={member} state={state} index={member} busto gesto={step.rank === 1 && scored ? "ok" : "n"} size={u(size(step))} />
                    ))}
                  </div>
                  <div className="jg-escalon" style={{ height: u(PEDESTAL[forma][step.rank - 1] ?? PEDESTAL[forma][2]), background: step.color, color: step.tinta }}>
                    <span>
                      <span className="jg-escalon-lugar">{step.rank}.º</span>
                      <b style={cabe(step.name, forma === "tele" ? 28 : 17, forma === "tele" ? (teams ? 260 : 125) : 74, 0.56)}>{step.name}</b>
                    </span>
                    <b className="jg-sf jg-num">{step.points}</b>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="jg-podio-pie">
            {paso === 0 ? (
              <button type="button" className="jg-cristal jg-press jg-descubrir" onClick={discover} autoFocus data-grupo="descubrir">
                Descubrir
              </button>
            ) : paso >= 4 ? (
              <>
                <ol className="jg-podio-resto" aria-label="El resto" data-cuantos={rest.length <= 3 ? "pocos" : rest.length <= 8 ? "medios" : "muchos"}>
                  {rest.map((step) => (
                    <li key={step.id} aria-label={`${step.rank}.º, ${step.name}, ${step.points}`}>
                      <Cara state={state} index={step.members[0]!} />
                      {rest.length <= 3 ? <span>{step.name}</span> : null}
                      <b className="jg-sf jg-num">{step.points}</b>
                    </li>
                  ))}
                </ol>
                <div className="jg-podio-botones">
                  <button type="button" className="jg-vidrio jg-press" disabled={starting} onClick={onAgain} data-grupo="otra">
                    {starting ? "Barajando…" : forma === "tele" ? "Otra partida" : "Otra partida, mismo grupo"}
                  </button>
                  <button type="button" className="jg-cristal jg-press" onClick={() => setSummary(true)} data-grupo="resumen">
                    {scored ? "Cómo se ganó" : "Ver la noche"}
                    <Ic name="sig" size={21} />
                  </button>
                </div>
              </>
            ) : null}
          </div>
          {paso === 0 || paso >= 4 ? (
            <button type="button" className="jg-vidrio jg-redondo jg-press jg-podio-engrane" aria-label="Ajustes de la partida" onClick={onGear}>
              <Ic name="engrane" size={forma === "tele" ? 24 : 20} />
            </button>
          ) : null}
        </main>
      )}
    </div>
  );
};

const Guardar = ({ film }: { film: GrupoFilm }) => {
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="jg-vidrio jg-redondo jg-press"
      data-on={saved ? "true" : undefined}
      disabled={saved || pending}
      aria-label={saved ? `${film.name}, en Quiero ver` : `Guardar ${film.name} en Quiero ver`}
      onClick={() =>
        start(async () => {
          const result = await answerOr(() => saveGrupoFilm(film.id), (error) => ({ ok: false as const, error }));
          if (result.ok) setSaved(true);
          else showActionError({ title: result.error });
        })
      }
    >
      <Ic name={saved ? "ok" : "guarda"} size={19} />
    </button>
  );
};

const GRAFICA = { tele: { w: 690, h: 240, gap: 46, cara: 50, hito: 52, linea: 8 }, tel: { w: 268, h: 168, gap: 36, cara: 36, hito: 38, linea: 6 }, acostado: { w: 380, h: 150, gap: 36, cara: 34, hito: 38, linea: 6 } } as const;

/** «Así se ganó»: one line per person, a dashed mark between categories, and the play that decided it. */
const Resumen = ({
  state,
  forma,
  night,
  color,
  onBack,
  onAgain,
  onNewGroup,
  starting,
}: {
  state: GrupoState;
  forma: Forma;
  night: GrupoFilm[];
  color: string;
  onBack: () => void;
  onAgain: () => void;
  onNewGroup: () => void;
  starting: boolean;
}) => {
  const noche = nocheOf(state);
  const premios = premiosOf(state);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus(), []);
  // Each award lands with its own note, one step higher than the last.
  const sound = state.sound;
  const awards = premios.length;
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    if (!sound || reduced || awards === 0) return;
    const timers = Array.from({ length: awards }, (_, index) => window.setTimeout(() => suena("premio", { j: index }), 500 + index * 260));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [sound, reduced, awards]);
  const nameOf = (id: string) => state.players.find((player) => player.id === id)?.name ?? "";
  const g = GRAFICA[forma];
  const teams = state.teams.length > 0;

  const chart = (() => {
    if (!noche) return null;
    const top = Math.max(1, ...noche.lineas.flatMap((line) => [line.final, ...line.steps.map((step) => step.total)]));
    const X = (at: number) => (at / noche.plays) * g.w;
    const Y = (total: number) => g.h - 6 - (total / top) * (g.h - 44);
    // Labels keep their distance; only the first five fit beside the lines.
    const fits = Math.min(noche.lineas.length, Math.floor(g.h / g.gap));
    // From the last one up, each label leaves room under it for the ones that follow.
    const heights = noche.lineas.slice(0, fits).map((line, order) => Math.min(Y(line.final), g.h - (fits - 1 - order) * g.gap));
    for (let order = 1; order < heights.length; order += 1) heights[order] = Math.max(heights[order]!, heights[order - 1]! + g.gap);
    return {
      hito: noche.hito && { x: Math.min(g.w - g.hito / 2, X(noche.hito.at)), y: Y(noche.hito.total) },
      Y,
      lineas: noche.lineas.map((line, order) => {
        let d = `M0 ${Y(0).toFixed(1)}`;
        for (const step of line.steps) d += ` H${X(step.at).toFixed(1)} V${Y(step.total).toFixed(1)}`;
        const index = state.players.findIndex((player) => player.id === line.id);
        const tono = teams ? EQUIPO[line.id as GrupoTeamId] : colorOf(state, index);
        return { ...line, index, tono, d: `${d} H${g.w}`, y: heights[order] ?? null, order };
      }),
    };
  })();

  return (
    <main className="jg-resumen" data-grupo="noche" data-sin-grafica={chart ? undefined : "true"}>
      <i className="jg-resumen-luz" aria-hidden="true" style={{ background: color }} />
      <header>
        <button ref={back} type="button" className="jg-resumen-atras" aria-label="Volver al podio" onClick={onBack}>
          <Ic name="atras" size={24} />
        </button>
        <h1 className="jg-sf">{noche ? (forma === "tele" ? "Así se ganó la noche" : "Así se ganó") : "La noche"}</h1>
        {noche ? <p>{noche.historia}</p> : null}
      </header>
      {chart && noche ? (
        <div
          className="jg-grafica"
          role="img"
          aria-label={`Puntos a lo largo de la partida. Al final: ${noche.lineas.map((line) => `${line.name} ${line.final}`).join(", ")}.`}
          style={{ width: u(g.w), height: u(g.h) }}
        >
          <div className="jg-grafica-tramos" aria-hidden="true">
            {noche.tramos.map((tramo, index) => (
              <span key={index} style={{ left: `${(tramo.from / noche.plays) * 100}%`, width: `${((tramo.to - tramo.from) / noche.plays) * 100}%` }}>
                {forma === "tele" && noche.tramos.length <= 4 ? GRUPO_CATEGORIES[tramo.category].label : noche.tramos.length <= 12 ? <Ic name={tramo.category} /> : null}
              </span>
            ))}
          </div>
          <svg viewBox={`0 0 ${g.w} ${g.h}`} aria-hidden="true">
            {[...chart.lineas].reverse().map((line) => (
              <path
                key={line.id}
                d={line.d}
                pathLength={1}
                stroke={line.tono.color}
                strokeWidth={line.order === 0 ? g.linea : line.y == null ? 2 : g.linea / 2}
                strokeOpacity={line.order === 0 ? 1 : line.y == null ? 0.4 : 0.8}
              />
            ))}
          </svg>
          {chart.hito ? (
            <span className="jg-bo jg-grafica-hito" aria-hidden="true" style={{ width: u(g.hito), height: u(g.hito), left: u(chart.hito.x - g.hito / 2), top: u(Math.max(-20, chart.hito.y - g.hito - 8)) }}>
              +{noche.hito!.gain}
            </span>
          ) : null}
          {chart.lineas.map((line) =>
            line.y == null ? null : (
              <span key={line.id} className="jg-grafica-quien" aria-hidden="true" style={{ top: u(line.y) }}>
                {teams ? <i style={{ background: line.tono.color, color: line.tono.tinta, width: u(g.cara * 0.8), height: u(g.cara * 0.8) }}>{line.name[0]}</i> : <Cara state={state} index={line.index} gesto={line.order === 0 ? "ok" : "n"} size={u(g.cara)} />}
                <b className="jg-sf jg-num">{line.final}</b>
              </span>
            ),
          )}
        </div>
      ) : null}
      {premios.length > 0 ? (
        <ul className="jg-premios" aria-label="Premios">
          {premios.map((premio, order) => {
            const index = state.players.findIndex((player) => player.id === premio.playerId);
            return (
              <li key={premio.label} style={{ "--i": order } as CSSProperties}>
                <Cara state={state} index={index} gesto={premio.sad ? "no" : "ok"} />
                <span>
                  <b>
                    {nameOf(premio.playerId)}
                    {forma === "tele" ? "" : `, ${premio.value}`}
                  </b>
                  <span>
                    {premio.label}
                    {premio.team && forma === "tele" ? ` · ${GRUPO_TEAM_NAMES[premio.team]}` : ""}
                  </span>
                </span>
                {forma === "tele" ? <span className="jg-bo jg-num">{premio.value}</span> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      <section className="jg-antojo" aria-label="Las películas de la noche">
        <div>
          {/* Only «Actores» played: no film to save. */}
          <h2 className="jg-sf">{night.length > 0 ? "¿Alguna se les antojó?" : "¿Otra?"}</h2>
          <div className="jg-antojo-botones" style={{ "--n": 2 } as CSSProperties}>
            <button type="button" className="jg-vidrio jg-press" onClick={onNewGroup}>
              Cambiar el grupo
            </button>
            <button type="button" className="jg-cristal jg-press" disabled={starting} onClick={onAgain}>
              {starting ? "Barajando…" : "Otra partida"}
              {forma === "tele" ? <Ic name="sig" size={19} /> : null}
            </button>
          </div>
        </div>
        {night.length > 0 ? (
          <ul>
            {night.map((film) => (
              <li key={film.id}>
                <PosterImage name={film.name} posterPath={film.posterPath} tmdbSize="w342" ratio="fill" sizes="(orientation: portrait) 30vw, 12vw" />
                <Guardar film={film} />
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </main>
  );
};
