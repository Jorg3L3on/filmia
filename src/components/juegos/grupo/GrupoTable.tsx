"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type ReactNode } from "react";
import { GrupoAjustes } from "@/components/juegos/grupo/GrupoAjustes";
import { GrupoBote } from "@/components/juegos/grupo/GrupoBote";
import { GrupoComodines } from "@/components/juegos/grupo/GrupoComodines";
import { GrupoEscalera } from "@/components/juegos/grupo/GrupoEscalera";
import { GrupoRebote } from "@/components/juegos/grupo/GrupoRebote";
import { GrupoReto } from "@/components/juegos/grupo/GrupoReto";
import { Cara, Marcador } from "@/components/juegos/grupo/GrupoMarcador";
import { Cartel, Categoria, lugarDe, Relevo } from "@/components/juegos/grupo/GrupoTurno";
import type { Forma } from "@/components/juegos/grupo/forma";
import { Elenco, type Gesto } from "@/components/juegos/monstruitos/Monstruito";
import { Ic } from "@/components/juegos/piezas/Ic";
import { Boleto, cabe, Cifra, Medidor, NumeroQueCae, u, vuela } from "@/components/juegos/piezas/Piezas";
import { cn } from "@/lib/cn";
import type { CaidaFase } from "@/lib/juegos/caida";
import {
  critterOf,
  currentCategory,
  currentPair,
  GRUPO_CATEGORIES,
  GRUPO_LENGTHS,
  GRUPO_STEPS_PER_CATEGORY,
  GRUPO_TEAM_NAMES,
  nextWorth,
  playsForPot,
  seatOf,
  visibleYear,
  type GrupoAction,
  type GrupoCategoryId,
  type GrupoFilm,
  type GrupoGuess,
  type GrupoState,
} from "@/lib/juegos/grupo/core";
import { boletosOf, butacasOf, pisoDe, preguntaCorta, primero, quienSuma, tentacion } from "@/lib/juegos/grupo/mesa";
import { calla, suena, type SuenaArgs } from "@/lib/juegos/sonidos";
import { usePrefersReducedMotion } from "@/lib/motion";

/**
 * The shared screen (FIL-I70; redrawn in FIL-I96 from the canvas «Juegos, rediseño»): two posters edge to
 * edge and one line across them. The shown number rests on the line; the hidden one climbs to it from
 * below, slower the closer they are. «Más» is over the line and «Menos» under it. The pot is the clock,
 * between both. The hidden number is only in the deck: nothing on screen shows it before the answer.
 */

const otra = { naranja: "azul", azul: "naranja" } as const;

const siguienteLabel = (state: GrupoState) => {
  const endsStint = state.step + 1 >= GRUPO_STEPS_PER_CATEGORY;
  const rounds = GRUPO_LENGTHS[state.length];
  const lastStint = state.categoryIndex === state.categories.length - 1 && rounds != null && state.round >= rounds;
  if (endsStint && lastStint) return "Ver el podio";
  if (endsStint) return "Siguiente categoría";
  const last = state.last;
  const team = state.players[state.turn]?.team ?? null;
  if (last?.steal && team) return `Le toca a ${GRUPO_TEAM_NAMES[team]}`;
  if (last?.ok || state.players.length === 1) return "Siguiente película";
  if (team && state.turnPoints > 0) return `¡Robo de ${GRUPO_TEAM_NAMES[otra[team]]}!`;
  if (team) return `Le toca a ${GRUPO_TEAM_NAMES[otra[team]]}`;
  return `Le toca a ${state.players[(state.turn + 1) % state.players.length]?.name ?? ""}`;
};

/** Points landing one by one on the scoreboard. */
type Reparto = { base: ReadonlyMap<string, number>; who: string; total: number; given: number; sad: readonly string[]; cry: string | null };

const metaDe = (film: GrupoFilm, year: number | null) => [film.originalName, year].filter(Boolean).join(" · ");
const nombreClass = (name: string) => (name.length > 36 ? "largo" : name.length > 20 ? "medio" : undefined);

/** The rail: the pair on screen, the one that just left and the one coming, so «Sigo» slides them. */
const Rieles = ({ deck, at, category, fase }: { deck: readonly GrupoFilm[]; at: number; category: GrupoCategoryId; fase: CaidaFase | null }) => (
  <div className="jg-rieles" aria-hidden="true">
    {[at - 1, at, at + 1, at + 2].flatMap((index) => {
      const film = deck[index];
      if (!film) return [];
      const close = index === at + 1 && fase != null && fase !== "sube";
      return [
        <Cartel
          key={`${category}:${index}`}
          film={film}
          sizes="50vw"
          priority={index <= at + 1}
          className="jg-carril"
          style={{ transform: `translateX(${(index - at) * 100}%)${close ? " scale(1.09)" : ""}`, filter: `brightness(${index <= at ? 0.86 : 1})` }}
        />,
      ];
    })}
  </div>
);

export const GrupoTable = ({ state, dispatch, forma }: { state: GrupoState; dispatch: Dispatch<GrupoAction>; forma: Forma }) => {
  const reduced = usePrefersReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [gear, setGear] = useState(false);
  /** The answer given on this screen (a restored reveal does not play again), and the one that landed. */
  const [liveAnswer, setLiveAnswer] = useState<string | null>(null);
  const [landed, setLanded] = useState<string | null>(null);
  const [fase, setFase] = useState<CaidaFase | null>(null);
  const [reparto, setReparto] = useState<Reparto | null>(null);
  const timers = useRef<number[]>([]);

  const pair = currentPair(state);
  const categoryId = currentCategory(state);
  const category = GRUPO_CATEGORIES[categoryId];
  const player = state.players[state.turn];
  const team = player?.team ?? null;
  const teamName = team ? GRUPO_TEAM_NAMES[team] : null;
  const potMode = playsForPot(state.mode);
  const last = state.last;
  const seat = player ? seatOf(state.players, player) : 0;

  const revealing = state.phase === "reveal" && pair != null && last != null;
  const answerKey = revealing ? `${state.id}:${pair[1].id}:${last.timedOut ? "timeout" : last.guess}` : null;
  const live = revealing && liveAnswer === answerKey;
  const falling = live && !reduced && landed !== answerKey;
  const settled = revealing && !falling;
  const asking = state.phase === "ask" && pair != null;
  const ok = settled && last.ok;
  const no = settled && !last.ok;
  const stealing = state.steal > 0;
  /** «Me planto» is flying its tickets. */
  const [guardando, setGuardando] = useState(false);
  const deciding = ok && potMode && !last.steal && !guardando;

  const son = useCallback(
    (...args: SuenaArgs) => {
      if (state.sound) suena(...args);
    },
    [state.sound],
  );

  const stop = useCallback(() => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  }, []);
  const later = (ms: number, run: () => void) => timers.current.push(window.setTimeout(run, ms));
  useEffect(
    () => () => {
      stop();
      calla();
    },
    [stop],
  );

  // Whatever was flying belongs to the play that just left the screen.
  const [playKey, setPlayKey] = useState(answerKey);
  if (playKey !== answerKey) {
    setPlayKey(answerKey);
    setReparto(null);
    setGuardando(false);
    setFase(null);
  }
  useEffect(() => stop, [answerKey, stop]);

  const base = new Map(butacasOf(state).map((each) => [each.id, each.points]));
  /** Until the number lands, the scoreboard keeps the points from before: it never tells the answer. */
  const before = falling && state.undo ? new Map(butacasOf(state.undo).map((each) => [each.id, each.points])) : base;
  const points = reparto ? new Map(reparto.base).set(reparto.who, (reparto.base.get(reparto.who) ?? 0) + reparto.given) : before;

  /** Sends `total` tickets one by one, faster the more there are; stops to shout when someone is passed. */
  const reparte = (from: ReadonlyMap<string, number>, who: string, total: number, wait: number, done: () => void) => {
    const own = from.get(who) ?? 0;
    const rivals = [...from].filter(([id]) => id !== who);
    const each = Math.max(80, Math.min(190, 1400 / total));
    const nameOf = (id: string) => butacasOf(state).find((entry) => entry.id === id)?.name ?? "";
    const seatFor = (id: string) => {
      const index = state.players.findIndex((candidate) => candidate.id === id || candidate.team === id);
      return seatOf(state.players, state.players[Math.max(0, index)]!);
    };
    let sad: string[] = [];
    setReparto({ base: from, who, total, given: 0, sad, cry: null });
    const give = (given: number) => {
      const now = own + given;
      const passed = rivals.filter(([, score]) => score >= own && score === now - 1).map(([id]) => id);
      const lead = passed.length > 0 && rivals.every(([, score]) => now > score);
      sad = [...sad, ...passed];
      const plural = team != null;
      const cry = passed.length === 0 ? undefined : lead ? `¡${nameOf(who)} toma la punta!` : `¡${plural ? "Pasaron" : "Pasaste"} a ${passed.map(nameOf).join(" y ")}!`;
      setReparto((current) => current && { ...current, given, sad, cry: cry ?? current.cry });
      son("boleto", { j: given - 1 });
      vuela(root.current, who);
      if (passed.length > 0) {
        if (lead) son("lider", { k: seat });
        else son("rebase", { k: seat, x: seatFor(passed[0]!) });
      }
      if (given < total) later(each + (passed.length > 0 ? 620 : 0), () => give(given + 1));
      else later(passed.length > 0 ? 1900 : 1100, done);
    };
    later(wait, () => give(1));
  };

  /** The number is on screen: the hit or the miss, and the points that fly at once («Clásico», a steal). */
  const land = () => {
    if (!revealing || !answerKey) return;
    setLanded(answerKey);
    setFase(null);
    calla();
    if (last.ok) son("acierto", { paso: last.steal ? 5 : last.streak, k: seat });
    else {
      const dropped = !last.steal && potMode ? last.turnPoints : last.steal ? last.worth : 0;
      const rivals = state.players.filter((each) => (team ? each.team !== team : each.id !== player?.id)).map((each) => seatOf(state.players, each));
      son("fallo", { k: seat, boletos: dropped > 0 ? Math.max(1, last.streak) : 0, rivales: dropped > 0 ? rivals : [] });
    }
    if (last.ok && (last.steal || !potMode) && !reduced && state.undo)
      reparte(new Map(butacasOf(state.undo).map((each) => [each.id, each.points])), quienSuma(state), last.worth, 520, () => setReparto(null));
  };
  const landNow = useRef(land);
  useEffect(() => {
    landNow.current = land;
  });
  // With reduced motion the number is there at once.
  useEffect(() => {
    if (live && reduced) landNow.current();
  }, [live, reduced]);

  // The cards' own sounds.
  const cueKey = state.phase === "intro" ? `c${state.round}.${state.categoryIndex}` : state.phase === "turn" ? `t${state.round}.${state.categoryIndex}.${state.step}.${state.turn}` : null;
  const cued = useRef<string | null>(null);
  useEffect(() => {
    if (!cueKey || cued.current === cueKey) return;
    cued.current = cueKey;
    // A reloaded page has no tap yet, so the browser would refuse the sound.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (cueKey.startsWith("c")) son("categoria");
    else if (stealing) son("robo");
    else son("turno", { k: seat });
  }, [cueKey, son, stealing, seat]);

  const answer = (guess: GrupoGuess) => {
    if (!asking) return;
    setLiveAnswer(`${state.id}:${pair[1].id}:${guess}`);
    setLanded(null);
    calla();
    dispatch({ type: "answer", guess });
  };
  /** The clock reached zero: a miss. The reducer ignores it if an answer already landed. */
  const timeUp = () => {
    if (!asking || state.timer <= 0) return;
    setLiveAnswer(`${state.id}:${pair[1].id}:timeout`);
    setLanded(null);
    calla();
    dispatch({ type: "timeout" });
  };
  const next = () => {
    if (!settled || guardando) return;
    stop();
    if (deciding) son("sigo", { racha: last.streak });
    else calla();
    dispatch({ type: "next" });
  };
  const bank = () => {
    if (!deciding) return;
    const total = state.turnPoints;
    if (reduced) {
      son("boleto", { j: total });
      dispatch({ type: "bank" });
      return;
    }
    setGuardando(true);
    reparte(base, quienSuma(state), total, 160, () => dispatch({ type: "bank" }));
  };
  const begin = (type: "begin" | "start-turn") => {
    calla();
    son("toque");
    dispatch({ type });
  };

  // A laptop host can play from the keyboard: ← ↓ lower, → ↑ higher, Enter / space next («Sigo»).
  useEffect(() => {
    if (gear) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey || event.altKey) return;
      if (asking && (event.key === "ArrowLeft" || event.key === "ArrowDown")) answer("lower");
      else if (asking && (event.key === "ArrowRight" || event.key === "ArrowUp")) answer("higher");
      else if (settled && (event.key === "Enter" || event.key === " ") && event.target === document.body) {
        event.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // --- What the table says ---------------------------------------------------

  const mine = quienSuma(state);
  const lostPot = no ? (last.steal ? state.steal : potMode ? last.turnPoints : 0) : 0;
  const myGesto: Gesto = ok ? "ok" : no ? "no" : "n";
  const gestos = new Map<string, Gesto>(
    [...points].map(([id, score]) => {
      if (id === mine) return [id, myGesto];
      if (lostPot > 0) return [id, "ok"];
      const own = points.get(mine) ?? 0;
      if (reparto?.sad.includes(id) || (deciding && score >= own && score < own + state.turnPoints)) return [id, "no"];
      return [id, "n"];
    }),
  );

  const said = last?.timedOut ? "Se acabó el tiempo" : last?.guess ? `Dijo «${(last.guess === "higher" ? category.higher : category.lower).toLowerCase()}»` : "";
  const potLeft = guardando && reparto ? state.turnPoints - reparto.given : state.turnPoints;
  const streak = player?.streak ?? 0;

  const words = ((): { title: string; line: string; tone?: "bien" | "mal"; strong?: boolean } => {
    if (!player) return { title: "", line: "" };
    if (asking) return stealing ? { title: `Roba ${player.name}`, line: `Una sola respuesta por ${teamName}` } : { title: `Juega ${player.name}`, line: lugarDe(state) };
    if (!settled) return { title: said, line: fase === "lenta" || fase === "calla" ? "Está cerrado…" : "Veamos…" };
    if (last!.steal)
      return last!.ok
        ? { title: reparto?.cry ?? `¡${teamName} se lo roba!`, line: `+${last!.worth} para ${teamName}, y sigue su turno`, tone: "bien" }
        : { title: last!.timedOut ? "Se acabó el tiempo" : "Robo fallido", line: `Nadie se lleva los ${state.steal}. Sigue ${teamName}.`, tone: "mal" };
    if (guardando) return { title: reparto?.cry ?? (potLeft > 0 ? "Guardando el bote" : "A salvo"), line: `+${state.turnPoints} para ${teamName ?? player.name}`, tone: "bien" };
    if (last!.ok)
      return potMode
        ? { title: `¡Bien, ${player.name}!`, line: tentacion(state), tone: "bien", strong: true }
        : { title: reparto?.cry ?? `¡Bien, ${player.name}!`, line: `+${last!.worth}${state.players.length > 1 ? ". Sigue tu turno" : ""}`, tone: "bien" };
    const title = last!.timedOut ? `Sin respuesta, ${player.name}` : `No era, ${player.name}`;
    const kept = points.get(mine) ?? 0;
    if (lostPot > 0) return { title, tone: "mal", line: team ? `Se ${lostPot === 1 ? "cae" : "caen"} ${lostPot}. ${GRUPO_TEAM_NAMES[otra[team]]} puede robar.` : `Se ${lostPot === 1 ? "cae" : "caen"} ${lostPot}.${kept > 0 ? ` Sus ${kept} guardados siguen.` : ""}` };
    return { title, tone: "mal", line: !potMode && last!.streak > 1 ? `Cierra con ${last!.streak} aciertos seguidos` : kept > 0 ? `Sus ${kept} guardados siguen.` : "Pasa el turno" };
  })();

  const tickets = pair ? boletosOf(state, { asking, settled, saved: guardando ? (reparto?.given ?? 0) : undefined }).filter((ticket) => !guardando || ticket.tone === "ganado") : [];
  const worth = nextWorth(state);

  const pot = (() => {
    if (!pair || !player) return null;
    const reloj =
      asking && state.timer > 0
        ? {
            seconds: state.timer,
            resetKey: `${state.id}:${pair[0].id}:${pair[1].id}`,
            paused: gear,
            onDone: timeUp,
            onSecond: (secs: number) => son("latido", { secs, racha: stealing ? 4 : streak }),
          }
        : null;
    // While the number climbs, the round keeps what it had when they answered.
    const potBefore = state.undo?.turnPoints ?? state.turnPoints;
    const streakBefore = state.undo?.players[state.turn]?.streak ?? 0;
    const calor = no ? 0 : Math.min(stealing ? 4 : asking || settled ? (last?.streak ?? streak) : streakBefore, 6);
    const common = { reloj, calor, acerto: ok && live, late: deciding ? (last!.streak >= 3 ? ("rapido" as const) : ("sigue" as const)) : undefined, className: "jg-mesa-medidor" };
    if (stealing) return settled && last!.ok ? <Medidor {...common} valor={last!.worth} label={`para ${teamName}`} tono="ganado" /> : <Medidor {...common} valor={state.steal} label={no ? "se pierden" : "en juego"} tono={no ? "perdido" : undefined} />;
    if (!potMode) return <Medidor {...common} valor={asking || settled ? (last?.streak ?? streak) : streakBefore} label="seguidos" tono={no && last!.streak > 0 ? "perdido" : undefined} />;
    if (no) return <Medidor {...common} valor={lostPot} label={lostPot > 0 ? "se caen" : "en el bote"} tono={lostPot > 0 ? "perdido" : undefined} />;
    return <Medidor {...common} valor={asking ? state.turnPoints : settled ? potLeft : potBefore} label="en el bote" />;
  })();

  const boletos = (
    <ol className="jg-boletos" aria-label={potMode ? "Boletos del turno" : "Aciertos del turno"}>
      {tickets.map((ticket, index) => (
        <Boleto key={`${index}${ticket.value}${ticket.tone === "perdido"}`} tono={ticket.tone}>
          {ticket.value}
        </Boleto>
      ))}
    </ol>
  );
  const stakes: ReactNode = stealing ? (
    <>
      Vale <b>+{state.steal}</b>
      <br />
      Fallar lo pierde
    </>
  ) : (
    <>
      {forma === "tele" ? "Este acierto vale" : "Vale"} <b>+{worth}</b>
      <br />
      {potMode ? (team && state.turnPoints > 0 ? "Fallar lo pone en robo" : "Fallar tira el bote") : "Fallar pasa el turno"}
    </>
  );
  const big = forma === "tele" ? 24 : 20;
  const buttons = !settled || guardando ? null : deciding ? (
    <div className="jg-decide">
      <button type="button" className="jg-cristal jg-press jg-dos" onClick={bank} data-grupo="plantarse">
        {team ? "Nos plantamos" : "Me planto"}
        <span>
          {team ? "Guardan" : "Guardas"} {state.turnPoints}
        </span>
      </button>
      <button type="button" className="jg-vidrio jg-press jg-dos" onClick={next} data-grupo="seguir">
        {team ? "Seguimos" : "Sigo"}
        <span>Por {last!.streak + 1} más</span>
      </button>
    </div>
  ) : (
    <button type="button" className="jg-cristal jg-press jg-siguiente" onClick={next} data-grupo="siguiente">
      {siguienteLabel(state)}
      <Ic name="sig" size={big} />
    </button>
  );

  const rounds = GRUPO_LENGTHS[state.length];
  const question = pair ? preguntaCorta(categoryId, pair[0].name) : "";
  const leftValue = pair ? category.format(pair[0].value) : "";
  const higher = pair ? pair[1].value > pair[0].value : false;
  const at = state.cursor[categoryId] ?? 0;
  const seated = <Cara state={state} gesto={myGesto} className="jg-turno-cara" />;
  const strongLine = (
    <p className={cn("jg-turno-linea", words.strong && "jg-turno-linea--oro")} data-grupo="linea">
      {words.line}
    </p>
  );

  return (
    <div
      ref={root}
      className={cn("jg-mesa", state.mode === "equipos" && "jg-mesa--equipos")}
      data-grupo="mesa"
      data-phase={state.phase}
      data-mode={state.mode}
      data-estado={asking ? "pregunta" : falling ? "cae" : guardando ? "guarda" : ok ? "acierto" : no ? "fallo" : undefined}
    >
      <Elenco critters={state.players.map((each) => critterOf(state.players, each))} />

      {state.phase === "intro" ? (
        <Categoria state={state} forma={forma} onBegin={() => begin("begin")} />
      ) : state.phase === "turn" ? (
        <Relevo state={state} forma={forma} onStart={() => begin("start-turn")} />
      ) : pair && player ? (
        <main className={cn("jg-duelo", no && live && lostPot > 0 && "jg-sacude")}>
          <Rieles deck={state.decks[categoryId] ?? []} at={at} category={categoryId} fase={falling ? fase : null} />
          <i className="jg-sombra" aria-hidden="true" />
          <i className="jg-luz" aria-hidden="true" />
          <i className="jg-velo" aria-hidden="true" data-on={falling && fase != null && fase !== "sube" ? "true" : undefined} />
          <i className="jg-costura" aria-hidden="true" />
          <i className="jg-linea" aria-hidden="true" />
          <i className="jg-linea jg-linea--apuesta" aria-hidden="true" />

          <section className="jg-dato" aria-label={pair[0].name} data-grupo-card="left">
            <p className="jg-dato-etiqueta">{category.caption}</p>
            <p className="jg-dato-valor jg-sf jg-num" data-largo={leftValue.length >= 8 ? "true" : undefined}>
              <Cifra>{leftValue}</Cifra>
            </p>
            <div className="jg-dato-nombre">
              <h2 className="jg-sf" data-nombre={nombreClass(pair[0].name)}>
                {pair[0].name}
              </h2>
              <p>
                {forma === "acostado" ? `${category.caption}${visibleYear(categoryId, pair[0].year, true) ? ` · ${pair[0].year}` : ""}` : metaDe(pair[0], visibleYear(categoryId, pair[0].year, true))}
              </p>
            </div>
          </section>

          <section className="jg-dato jg-dato--oculto" aria-label={pair[1].name} data-grupo-card="right" data-largo={category.format(pair[1].value).length >= 8 ? "true" : undefined}>
            <div className="jg-dato-nombre" data-arriba={(settled && !higher) || (falling && !(fase === "cae" && higher)) ? "true" : undefined}>
              <h2 className="jg-sf" data-nombre={nombreClass(pair[1].name)}>
                {pair[1].name}
              </h2>
              {asking && forma !== "tel" ? <p className="jg-dato-pregunta">{question}</p> : <p>{metaDe(pair[1], visibleYear(categoryId, pair[1].year, !asking))}</p>}
            </div>
            {revealing ? (
              <NumeroQueCae
                key={answerKey}
                shown={pair[0].value}
                hidden={pair[1].value}
                floor={pisoDe(categoryId, pair[0].value)}
                corre={falling}
                format={(value) => category.format(category.id === "imdb" || value >= 1_000_000 ? value : Math.max(0, Math.round(value)))}
                tono={ok ? "bien" : no ? "mal" : undefined}
                golpe={settled && live}
                diferencia={settled ? category.difference(pair[0].value, pair[1].value) : null}
                onFase={(now, ms) => {
                  setFase(now);
                  if (now === "sube") son("subida", { d: ms / 1000 });
                  if (now === "calla") calla();
                }}
                onTic={(r) => son("cuenta", { r })}
                onLanded={land}
              />
            ) : null}
          </section>

          {asking ? (
            <>
              <button type="button" className="jg-zona jg-zona--mas" onClick={() => answer("higher")} data-grupo-key="higher">
                <span className="jg-vidrio jg-press">
                  <Ic name="mas" size={forma === "tele" ? 30 : 24} />
                  {category.higher}
                </span>
              </button>
              <button type="button" className="jg-zona jg-zona--menos" onClick={() => answer("lower")} data-grupo-key="lower">
                <span className="jg-vidrio jg-press">
                  <Ic name="menos" size={forma === "tele" ? 30 : 24} />
                  {category.lower}
                </span>
              </button>
            </>
          ) : null}

          <section className="jg-turno" aria-label="El turno" data-tono={words.tone}>
            {forma === "tel" ? (
              <>
                <div className="jg-turno-quien">
                  {seated}
                  <p className="jg-sf jg-turno-nombre" style={{ fontSize: u(Math.max(14, Math.min(21, 160 / player.name.length))) }}>
                    {player.name}
                  </p>
                  <p className="jg-turno-lado">{asking ? (stealing ? `Roba para ${teamName}` : lugarDe(state)) : said}</p>
                </div>
                <div className="jg-turno-dice" aria-live="polite">
                  <h1 className="jg-sf">{asking ? question : falling ? words.line : words.title}</h1>
                  {settled && !no ? strongLine : null}
                </div>
                <div className="jg-turno-pie">
                  {asking || falling ? (
                    <div className="jg-turno-apuesta">
                      {boletos}
                      <p>{stakes}</p>
                    </div>
                  ) : (
                    <>
                      {no ? strongLine : null}
                      {buttons ?? <div className="jg-turno-apuesta">{boletos}</div>}
                    </>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="jg-turno-quien">
                  {seated}
                  <div aria-live="polite">
                    <p className="jg-sf jg-turno-titulo" style={cabe(words.title, forma === "tele" ? 33 : 20, forma === "tele" ? 330 : 200, 0.5)}>
                      {words.title}
                    </p>
                    {strongLine}
                  </div>
                </div>
                {boletos}
                <div className="jg-turno-lado">{buttons ?? (asking || falling ? <p>{stakes}</p> : null)}</div>
              </>
            )}
          </section>
          {pot}
        </main>
      ) : null}

      {state.phase === "intro" ? null : (
        <Marcador state={state} forma={forma} points={points} gestos={gestos} />
      )}
      <div className="jg-donde">
        {state.phase === "intro" ? null : (
          <div>
            <p>
              {category.label}
              {rounds === 1 ? "" : ` · vuelta ${state.round}${rounds ? ` de ${rounds}` : ""}`}
            </p>
            <div className="jg-pasos" role="img" aria-label={`Película ${Math.min(state.step + 1, GRUPO_STEPS_PER_CATEGORY)} de ${GRUPO_STEPS_PER_CATEGORY}`}>
              {Array.from({ length: GRUPO_STEPS_PER_CATEGORY }, (_, index) => (
                <i key={index} data-paso={index < state.step ? "hecho" : index === state.step ? "ahora" : undefined} />
              ))}
            </div>
          </div>
        )}
        <button type="button" className="jg-vidrio jg-redondo jg-press" aria-label="Ajustes de la partida" disabled={guardando || falling} onClick={() => setGear(true)}>
          <Ic name="engrane" size={forma === "tele" ? 24 : 20} />
        </button>
      </div>

      <GrupoBote state={state} />
      <GrupoEscalera state={state} />
      <GrupoRebote state={state} />
      <GrupoComodines state={state} />
      <GrupoReto state={state} />
      {gear ? <GrupoAjustes state={state} dispatch={dispatch} onClose={() => setGear(false)} /> : null}
      <p className="sr-only" aria-live="polite">
        {primero(points) && settled ? `Va primero ${butacasOf(state).find((each) => each.id === primero(points))?.name}` : ""}
      </p>
    </div>
  );
};
