"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { answerMayorStep, startMayorFree, timeoutMayorStep } from "@/app/actions/juegos";
import { useForma } from "@/components/juegos/grupo/forma";
import { LensPill, LensSheet } from "@/components/juegos/MayorLentes";
import { Elenco, Monstruito } from "@/components/juegos/monstruitos/Monstruito";
import { critterDe } from "@/components/juegos/monstruitos/quien";
import { Encabezado } from "@/components/juegos/piezas/Encabezado";
import { Ic } from "@/components/juegos/piezas/Ic";
import { Cifra, Confeti, Medidor, NumeroQueCae, Tira } from "@/components/juegos/piezas/Piezas";
import { useSuena } from "@/components/juegos/piezas/Sonido";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import type { CaidaFase } from "@/lib/juegos/caida";
import { dailyNumber, MAYOR_LENSES, MAYOR_RITMO, mayorPiso, mayorRevealMs, type MayorGuess, type MayorLensId } from "@/lib/juegos/mayor/core";
import type { MayorAnswerOutcome, MayorCard, MayorStep, MayorView } from "@/lib/juegos/mayor/store";
import { RETAR_PATH, suddenDeathTrack } from "@/lib/juegos/retos/core";
import { calla } from "@/lib/juegos/sonidos";
import { usePrefersReducedMotion } from "@/lib/motion";
import { showActionError } from "@/lib/toast-alerts";
import "@/components/juegos/grupo/grupo.css";
import "@/components/juegos/otros.css";

/** How long the landed number stays before the next pair. */
const HOLD_MS = 900;
const HOLD_MISS_MS = 1500;

type Reveal = { value: string; correct: boolean };
type Phase = "idle" | "waiting" | "counting" | "revealed";
export type MayorRival = { name: string; initial: string; score: number };

/** «2 h 10 min» → 130. */
const parseRuntime = (text: string) => {
  const hours = /(\d+)\s*h/.exec(text)?.[1];
  const minutes = /(\d+)\s*min/.exec(text)?.[1];
  return (hours ? Number(hours) * 60 : 0) + (minutes ? Number(minutes) : 0);
};

/** The value as a count: tenths for IMDb, units otherwise. */
const unitsOf = (lens: MayorLensId, text: string): number | null => {
  const value = lens === "runtime" ? parseRuntime(text) : Number.parseFloat(text);
  if (!Number.isFinite(value)) return null;
  return lens === "imdb" ? Math.round(value * 10) : Math.round(value);
};

const formatUnits = (lens: MayorLensId, units: number) => {
  const whole = Math.max(0, Math.round(units));
  if (lens === "imdb") return (whole / 10).toFixed(1);
  return lens === "runtime" ? MAYOR_LENSES.runtime.format(whole) : String(whole);
};

/** «0.2 más», «3 años antes», «12 min más». */
const diferencia = (lens: MayorLensId, from: number, to: number) => {
  const size = Math.abs(to - from);
  if (size === 0) return "Iguales";
  if (lens === "year") return `${size} ${size === 1 ? "año" : "años"} ${to > from ? "después" : "antes"}`;
  return `${lens === "imdb" ? (size / 10).toFixed(1) : lens === "runtime" ? `${size} min` : size} ${to > from ? "más" : "menos"}`;
};

/** What each lens asks. «Más» is always over the line and «Menos» under it. */
const PREGUNTA: Record<MayorLensId, { dato: string; mas: string; menos: string; pregunta: (name: string) => string }> = {
  imdb: { dato: "Nota de IMDb", mas: "Más", menos: "Menos", pregunta: (name) => `¿Tiene más o menos nota que ${name}?` },
  year: { dato: "Año de estreno", mas: "Después", menos: "Antes", pregunta: (name) => `¿Se estrenó antes o después que ${name}?` },
  runtime: { dato: "Duración", mas: "Más", menos: "Menos", pregunta: (name) => `¿Dura más o menos que ${name}?` },
  critica: { dato: "Público en IMDb", mas: "Más", menos: "Menos", pregunta: () => "¿La crítica le puso más o menos que el público?" },
};

const nombreClass = (name: string) => (name.length > 36 ? "largo" : name.length > 20 ? "medio" : undefined);

/** Muerte súbita (FIL-I53-2): the person's monster on its way to where the rival fell. */
const Carrera = ({ rival, view, ok, no }: { rival: MayorRival; view: MayorView; ok: boolean; no: boolean }) => {
  const track = suddenDeathTrack({ rivalName: rival.name, rivalScore: rival.score, mine: view.score, total: view.total });
  return (
    <div className="jg-carrera" data-mayor="subita">
      <div className="jg-carrera-pista" role="img" aria-label={track.label}>
        <i style={{ width: `${track.mePct}%` }} />
        {track.rivalPct != null ? (
          <span className="jg-carrera-quien" style={{ left: `${track.rivalPct}%` }} data-mayor-marca="rival" data-par={track.rivalPair ?? undefined}>
            <Monstruito critter={critterDe(rival.name)} seat={1} gesto={view.score > rival.score ? "no" : "n"} size="100%" />
          </span>
        ) : null}
        <span className="jg-carrera-quien" style={{ left: `${track.mePct}%` }} data-mayor-marca="tu">
          <Monstruito critter={0} seat={0} gesto={ok ? "ok" : no ? "no" : "n"} size="100%" />
        </span>
      </div>
      <p>{track.line}</p>
    </div>
  );
};

const nada = () => () => {};

/**
 * Mayor o menor alone (FIL-I52, drawn in FIL-I96 on the board «Diaria»): a free streak, the daily or a
 * reto. Two posters edge to edge and the line: the known number rests on it and the hidden one climbs
 * from below. The server judges each answer and only then sends the hidden value. A daily or a reto
 * that ends hands over to the server-rendered result (router refresh).
 */
export const MayorGame = ({
  initialView,
  endExtra,
  lensRecords,
  answerAction = answerMayorStep,
  rival,
  timeoutAction = timeoutMayorStep,
  onChangeTime,
  title = "Mayor o menor",
  backHref,
  backLabel,
}: {
  initialView: MayorView;
  /** Free streak only: shown in the end screen under «Retar» (today's daily, when not played). */
  endExtra?: ReactNode;
  /** Free records per lens: the header pill opens the lens sheet (free streak only). */
  lensRecords?: Partial<Record<MayorLensId, number>>;
  /** Where answers go: the free/daily action by default; a reto or a link passes its own (FIL-I53). */
  answerAction?: (partidaId: string, index: number, guess: string) => Promise<MayorAnswerOutcome>;
  /** Muerte súbita: the sender's streak, drawn as a race. */
  rival?: MayorRival | null;
  /** Free streak with a clock (FIL-I73-4): the client's clock reached zero; the server checks its own. */
  timeoutAction?: (partidaId: string, index: number) => Promise<MayorAnswerOutcome>;
  /** Free streak: «Cambiar el tiempo» on the end screen goes back to choosing it. */
  onChangeTime?: () => void;
  title?: string;
  backHref?: string;
  backLabel?: string;
}) => {
  const router = useRouter();
  const reduced = usePrefersReducedMotion();
  const son = useSuena();
  const forma = useForma();
  // The board depends on the window's shape, which the server does not know.
  const listo = useSyncExternalStore(nada, () => true, () => false);
  const [view, setView] = useState(initialView);
  // The step on screen: kept after the last answer so the revealed value stays visible.
  const [shown, setShown] = useState<MayorStep | null>(initialView.step);
  /** The films of the rail by their place in the chain, so the pair slides and the next one is loaded. */
  const [riel, setRiel] = useState<Record<number, MayorCard>>(() => rielDe({}, initialView));
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [fase, setFase] = useState<CaidaFase | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [picked, setPicked] = useState<MayorGuess | null>(null);
  const [lensOpen, setLensOpen] = useState(false);
  // The time ran out on the last step: the streak ended as a miss (FIL-I73-4).
  const [timedOut, setTimedOut] = useState(false);
  /** The record when this streak began, to know the moment it falls. */
  const [marca, setMarca] = useState(initialView.best);
  const next = useRef<MayorView | null>(null);
  const timer = useRef<number | null>(null);
  const retry = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
      if (retry.current) window.clearTimeout(retry.current);
    },
    [],
  );

  const lens = MAYOR_LENSES[view.lens];
  const ask = PREGUNTA[view.lens];
  const single = lens.shape === "single";
  const ended = view.finished;
  const libre = view.mode === "libre";
  const diaria = view.mode === "diaria";
  const falling = phase === "counting";
  const landed = reveal != null && !falling;
  const ok = landed && reveal.correct;
  const no = landed && !reveal.correct;
  const asking = phase === "idle" && !ended && shown != null;
  // Until the next view lands, the answer just revealed already counts.
  const answers = landed && !ended ? [...view.answers, reveal.correct] : view.answers;
  const hits = answers.filter(Boolean).length;
  const streak = diaria ? hits : view.score + (ok && !ended ? 1 : 0);
  const record = libre && marca > 0 && streak > marca;

  const answer = async (guess: MayorGuess) => {
    if (!shown || phase !== "idle") return;
    son("toque");
    setPicked(guess);
    setPhase("waiting");
    let outcome: MayorAnswerOutcome;
    try {
      outcome = await answerAction(view.partidaId, shown.index, guess);
    } catch {
      // Nothing changed on screen; the partida is saved on the server and picks up from here.
      setPicked(null);
      setPhase("idle");
      showActionError({ title: "Sin conexión", description: "Tu partida sigue guardada. Vuelve a intentarlo." });
      return;
    }
    if (!outcome.ok) {
      setPicked(null);
      setPhase("idle");
      if (outcome.view) {
        const fresh = outcome.view;
        setView(fresh);
        setShown(fresh.step ?? shown);
        setRiel((current) => rielDe(current, fresh));
      } else {
        showActionError({ title: "No se pudo contestar", description: outcome.error });
      }
      return;
    }
    settle(outcome, shown);
  };

  /** An accepted outcome (an answer or the time running out): the number climbs, then `land`. */
  const settle = (outcome: Extract<MayorAnswerOutcome, { ok: true }>, step: MayorStep) => {
    next.current = outcome.view;
    setReveal({ value: outcome.revealed, correct: outcome.correct });
    setRiel((current) => rielDe(current, outcome.view));
    if (outcome.timedOut) setTimedOut(true);
    const from = unitsOf(view.lens, step.left.value);
    const to = unitsOf(view.lens, outcome.revealed);
    if (reduced || from == null || to == null) {
      // The clock of the next pair waits for the climb on the server, so the pause is as long here.
      const waits = view.timer && from != null && to != null ? mayorRevealMs(view.lens, view.lens === "imdb" ? from / 10 : from, view.lens === "imdb" ? to / 10 : to) : 0;
      land(outcome.correct, waits);
    } else setPhase("counting");
  };

  const land = (correct: boolean, extra = 0) => {
    const after = next.current;
    setFase(null);
    setPhase("revealed");
    calla();
    const run = streak + 1;
    if (!correct) son("fallo", { k: 0, boletos: libre && view.score > 0 ? Math.min(view.score, 6) : 0 });
    else if (libre && marca > 0 && run === marca + 1) son("lider", { k: 0 });
    else son("acierto", { paso: Math.min(run, 6), k: 0 });
    if (!after) return;
    timer.current = window.setTimeout(
      () => {
        if (after.finished) {
          // The last pair stays on screen; a daily or a reto then shows its result.
          setView(after);
          setPhase("idle");
          if (after.mode !== "libre") timer.current = window.setTimeout(() => router.refresh(), 400);
          return;
        }
        setView(after);
        setShown(after.step);
        setReveal(null);
        setPicked(null);
        setPhase("idle");
      },
      (correct ? HOLD_MS : HOLD_MISS_MS) + extra,
    );
  };

  /** The ring emptied: the server checks its own clock; if it says there is still time, ask again. */
  const timeUp = async (tries = 0) => {
    if (!shown || phase !== "idle" || tries > 6) return;
    setPicked(null);
    setPhase("waiting");
    let outcome: MayorAnswerOutcome;
    try {
      outcome = await timeoutAction(view.partidaId, shown.index);
    } catch {
      setPhase("idle");
      showActionError({ title: "Sin conexión", description: "Tu partida sigue guardada. Vuelve a intentarlo." });
      return;
    }
    if (outcome.ok) {
      settle(outcome, shown);
      return;
    }
    setPhase("idle");
    if (outcome.view && !outcome.view.finished && outcome.view.step?.index === shown.index && outcome.view.timer) {
      // A little time is left on the server's clock: try again when it is up.
      const left = Math.max(150, outcome.view.timer.seconds * 1000 - outcome.view.timer.elapsedMs + 60);
      retry.current = window.setTimeout(() => void timeUpRef.current(tries + 1), left);
    } else if (outcome.view) {
      setView(outcome.view);
      setShown(outcome.view.step ?? shown);
    }
  };
  const timeUpRef = useRef(timeUp);
  useEffect(() => {
    timeUpRef.current = timeUp;
  });

  const again = async () => {
    setPhase("waiting");
    try {
      const outcome = await startMayorFree(view.lens, view.timer?.seconds ?? 0);
      if (!outcome.ok) {
        showActionError({ title: "No se pudo empezar", description: outcome.error });
        return;
      }
      setMarca(Math.max(marca, view.score));
      setView(outcome.view);
      setShown(outcome.view.step);
      setRiel(rielDe({}, outcome.view));
      setReveal(null);
      setPicked(null);
      setTimedOut(false);
      son("turno", { k: 0 });
    } catch {
      showActionError({ title: "Sin conexión", description: "Revisa tu conexión y vuelve a intentarlo." });
    } finally {
      setPhase("idle");
    }
  };

  // ← ↓ lower, → ↑ higher.
  useEffect(() => {
    if (!asking || lensOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowDown") void answer("menor");
      else if (event.key === "ArrowRight" || event.key === "ArrowUp") void answer("mayor");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const at = shown?.index ?? 0;
  const from = shown ? unitsOf(view.lens, shown.left.value) : null;
  const to = reveal ? unitsOf(view.lens, reveal.value) : null;
  const higher = from != null && to != null && to > from;
  const larga = (text: string) => (text.length >= 8 ? "true" : undefined);
  const van = `${hits} ${hits === 1 ? "acierto" : "aciertos"} en ${answers.length} de ${view.total}`;
  const guessed = picked ? `Dijiste «${(picked === "mayor" ? ask.mas : ask.menos).toLowerCase()}»` : "";

  const dice = ok
    ? record && streak === marca + 1
      ? "¡Nuevo récord!"
      : "¡Bien!"
    : no
      ? timedOut
        ? "Se acabó el tiempo"
        : "No era"
      : falling || phase === "waiting"
        ? fase === "lenta" || fase === "calla"
          ? "Está cerrado…"
          : guessed || "Se acabó el tiempo"
        : shown
          ? ask.pregunta(shown.left.name)
          : "";
  const pie = libre ? (marca === 0 ? "Tu primera racha con este dato" : record ? `Tu récord era ${marca}` : `Tu récord es ${marca}`) : null;

  return (
    <div
      className="jg jg-sala jg-solo"
      data-forma={forma}
      data-modo={view.mode}
      data-listo={listo ? "true" : undefined}
      data-mayor={ended ? "fin" : "jugando"}
      data-estado={falling ? "cae" : ok ? "acierto" : no ? "fallo" : "pregunta"}
    >
      {rival ? <Elenco critters={[0, critterDe(rival.name)]} /> : null}
      <main className={cn("jg-duelo", no && !ended && "jg-sacude")}>
        <div className={cn("jg-rieles", single && "jg-rieles--uno")} aria-hidden="true">
          {[at - 1, at, at + 1, at + 2].flatMap((index) => {
            const film = riel[index];
            if (!film || (single && index === at + 2)) return [];
            const close = index === at + 1 && fase != null && fase !== "sube" && !single;
            return [
              <div
                key={`${view.partidaId}:${index}`}
                className="jg-cartel jg-carril"
                style={{ transform: `translateX(${(index - at) * 100}%)${close ? " scale(1.09)" : ""}`, filter: `brightness(${index <= at ? 0.86 : 1})` }}
              >
                <PosterImage name={film.name} posterPath={film.posterPath} ratio="fill" responsive sizes={single ? "100vw" : "50vw"} priority={index <= at + 1} />
              </div>,
            ];
          })}
        </div>
        <i className="jg-sombra" aria-hidden="true" />
        <i className="jg-luz" aria-hidden="true" />
        <i className="jg-velo" aria-hidden="true" data-on={falling && fase != null && fase !== "sube" ? "true" : undefined} />
        <i className="jg-costura" aria-hidden="true" />
        <i className="jg-linea" aria-hidden="true" />
        <i className="jg-linea jg-linea--apuesta" aria-hidden="true" />

        {shown ? (
          <>
            <section className="jg-dato" aria-label={shown.left.name} data-mayor-card="top">
              <p className="jg-dato-etiqueta">{ask.dato}</p>
              <p className="jg-dato-valor jg-sf jg-num" data-largo={larga(shown.left.value)}>
                <Cifra>{shown.left.value}</Cifra>
              </p>
              <div className="jg-dato-nombre">
                <h2 className="jg-sf" data-nombre={nombreClass(shown.left.name)}>
                  {shown.left.name}
                </h2>
              </div>
            </section>
            <section className="jg-dato jg-dato--oculto" aria-label={single ? "La crítica" : shown.right.name} data-mayor-card="bottom" data-largo={reveal ? larga(reveal.value) : undefined}>
              <div className="jg-dato-nombre" data-arriba={(landed && !higher) || (falling && !(fase === "cae" && higher)) ? "true" : undefined}>
                <h2 className="jg-sf" data-nombre={single ? undefined : nombreClass(shown.right.name)}>
                  {single ? "Crítica en Rotten Tomatoes" : shown.right.name}
                </h2>
              </div>
              {reveal && from != null && to != null ? (
                <NumeroQueCae
                  key={`${view.partidaId}:${at}`}
                  shown={from}
                  hidden={to}
                  floor={mayorPiso(view.lens, from)}
                  ritmo={MAYOR_RITMO}
                  corre={falling}
                  format={(value) => formatUnits(view.lens, value)}
                  tono={ok ? "bien" : no ? "mal" : undefined}
                  golpe={landed && !ended}
                  diferencia={landed ? diferencia(view.lens, from, to) : null}
                  onFase={(now, ms) => {
                    setFase(now);
                    if (now === "sube") son("subida", { d: ms / 1000 });
                    if (now === "calla") calla();
                  }}
                  onTic={(r) => son("cuenta", { r })}
                  onLanded={() => land(reveal.correct)}
                />
              ) : null}
            </section>
          </>
        ) : null}

        {asking ? (
          <>
            <button type="button" className="jg-zona jg-zona--mas" onClick={() => answer("mayor")} data-mayor-key="mayor">
              <span className="jg-vidrio jg-press">
                <Ic name="mas" size={forma === "tele" ? 30 : 24} />
                {ask.mas}
              </span>
            </button>
            <button type="button" className="jg-zona jg-zona--menos" onClick={() => answer("menor")} data-mayor-key="menor">
              <span className="jg-vidrio jg-press">
                <Ic name="menos" size={forma === "tele" ? 30 : 24} />
                {ask.menos}
              </span>
            </button>
          </>
        ) : null}

        {ended && libre ? (
          <section className="jg-cierre" data-mayor="cierre">
            {record ? <Confeti count={26} /> : null}
            <div className="jg-cierre-cuenta">
              <b className="jg-sf jg-num jg-neon">{view.score}</b>
              <div>
                <h2 className="jg-sf">{record || (marca === 0 && view.score > 0) ? "¡Nuevo récord!" : view.answers.at(-1) === false ? "Hasta aquí llegaste" : "Te las llevaste todas"}</h2>
                <p>
                  {timedOut ? "Se acabó el tiempo. " : ""}
                  {view.score > marca ? (marca > 0 ? `Tu mejor racha era de ${marca}.` : "Es tu primera marca con este dato.") : `Tu récord con ${lens.short} sigue en ${marca}.`}
                </p>
              </div>
            </div>
            <div className="jg-cierre-botones">
              <button type="button" onClick={again} disabled={phase !== "idle"} className="jg-cristal jg-press" data-mayor="otra-vez">
                Otra vez{view.timer && view.timer.seconds > 0 ? ` · ${view.timer.seconds} s` : ""}
              </button>
              {view.score > 0 ? (
                <Link href={`${RETAR_PATH}?juego=mayor&partida=${view.partidaId}`} className="jg-vidrio jg-press" data-mayor="retar">
                  Retar a alguien
                </Link>
              ) : null}
              {onChangeTime ? (
                <button type="button" onClick={onChangeTime} disabled={phase !== "idle"} className="jg-vidrio jg-press" data-mayor="cambiar-tiempo">
                  Cambiar el tiempo
                </button>
              ) : null}
            </div>
            {endExtra}
          </section>
        ) : (
          <section className="jg-solo-pie" data-tono={ok ? "bien" : no ? "mal" : undefined}>
            <h2 className="jg-sf" aria-live="polite">
              {ended ? "Contando tus aciertos…" : dice}
            </h2>
            {diaria ? (
              <>
                <Tira results={answers} total={view.total} label={van} />
                <p>{van}</p>
              </>
            ) : rival ? (
              <Carrera rival={rival} view={view} ok={ok} no={no} />
            ) : (
              <p>{pie ?? "Hasta el primer fallo"}</p>
            )}
          </section>
        )}

        {diaria || ended ? null : (
          <Medidor
            className="jg-mesa-medidor"
            valor={streak}
            label={streak === 1 ? "acierto" : "seguidos"}
            tono={no && view.score > 0 ? "perdido" : undefined}
            calor={no ? 0 : Math.min(streak, 6)}
            acerto={ok}
            reloj={
              view.timer && shown
                ? {
                    seconds: view.timer.seconds,
                    resetKey: `${view.partidaId}-${shown.index}`,
                    startElapsedMs: view.timer.elapsedMs,
                    paused: phase !== "idle",
                    onDone: () => void timeUp(),
                    onSecond: (secs) => son("latido", { secs, racha: Math.min(streak, 6) }),
                  }
                : null
            }
          />
        )}
      </main>

      <Encabezado
        titulo={title}
        detalle={diaria ? `n.º ${dailyNumber(view.day ?? "")}` : undefined}
        volver={backHref}
        volverLabel={backLabel}
        derecha={lensRecords ? <LensPill label={lens.short} onOpen={() => setLensOpen(true)} open={lensOpen} /> : null}
        sonido
      />
      {lensRecords ? (
        <LensSheet
          open={lensOpen}
          onClose={() => setLensOpen(false)}
          current={view.lens}
          records={{ ...lensRecords, [view.lens]: Math.max(lensRecords[view.lens] ?? 0, view.best) }}
        />
      ) : null}
    </div>
  );
};

/** Adds a step's films to the rail; «single» lenses have one film per step. */
const rielDe = (riel: Record<number, MayorCard>, view: MayorView): Record<number, MayorCard> => {
  const step = view.step;
  if (!step) return riel;
  return MAYOR_LENSES[view.lens].shape === "single" ? { ...riel, [step.index]: step.right } : { ...riel, [step.index]: step.left, [step.index + 1]: step.right };
};
