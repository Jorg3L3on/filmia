"use client";

import { useEffect, useRef, useState } from "react";
import { answerTriviaQuestion, askTriviaQuestion } from "@/app/actions/retos";
import { Elenco, Monstruito } from "@/components/juegos/monstruitos/Monstruito";
import { critterDe } from "@/components/juegos/monstruitos/quien";
import { Encabezado, Juego } from "@/components/juegos/piezas/Encabezado";
import { Boleto, Tira } from "@/components/juegos/piezas/Piezas";
import { useSuena } from "@/components/juegos/piezas/Sonido";
import { AbreResultado } from "@/components/juegos/VerResultado";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { DUELOS_PATH } from "@/lib/juegos/retos/core";
import type { TriviaAnswer, TriviaView } from "@/lib/juegos/retos/trivia";
import { TRIVIA_MS, TRIVIA_SECONDS } from "@/lib/juegos/retos/trivia-core";
import { dismissErrorToasts } from "@/lib/toast";
import { showActionError } from "@/lib/toast-alerts";

type Reveal = { choice: number; right: number; points: number; elapsedMs: number; rival: TriviaAnswer | null };

/** The clock reached zero without a connection: how long until asking again. */
const OFFLINE_RETRY_MS = 3000;

const KEYS = ["A", "B", "C", "D"];
const CIRCUMFERENCE = 2 * Math.PI * 45;

/**
 * Duelo de trivia (FIL-I53-5, drawn in FIL-I96 on the board «Trivia»). The question appears only when the
 * person asks for it, and its 15 seconds run on the server: the clock here mirrors the time it gave.
 * After answering, the right option shows, with what the rival chose if they already played.
 */
export const TriviaGame = ({
  initialView,
  rival,
  rivalAnswers,
}: {
  initialView: TriviaView;
  rival: { name: string; initial: string } | null;
  /** The rival's answers to the questions already answered (never ahead). */
  rivalAnswers: TriviaAnswer[];
}) => {
  const son = useSuena();
  const beaten = useRef<number | null>(null);
  const [view, setView] = useState(initialView);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [rivalSeen, setRivalSeen] = useState<TriviaAnswer[]>(rivalAnswers);
  const [pending, setPending] = useState(false);
  const [msLeft, setMsLeft] = useState<number | null>(initialView.msLeft);
  const deadline = useRef<number | null>(null);
  const answering = useRef(false);
  const retry = useRef<number | null>(null);
  useEffect(() => () => window.clearTimeout(retry.current ?? undefined), []);

  // A question already handed over (a reload): its clock keeps the time the server says is left.
  useEffect(() => {
    if (initialView.msLeft != null && deadline.current == null) deadline.current = Date.now() + initialView.msLeft;
  }, [initialView.msLeft]);

  const answer = async (choice: number) => {
    if (!view.question || answering.current || reveal) return;
    answering.current = true;
    setPending(true);
    if (choice >= 0) son("toque");
    try {
      const outcome = await answerTriviaQuestion(view.partidaId, view.index, choice);
      if (!outcome.ok) {
        if (outcome.view) {
          setView(outcome.view);
          deadline.current = outcome.view.msLeft != null ? Date.now() + outcome.view.msLeft : null;
        } else showActionError({ title: "No se pudo contestar", description: outcome.error });
        return;
      }
      dismissErrorToasts();
      deadline.current = null;
      setMsLeft(null);
      if (outcome.points > 0) son("acierto", { paso: Math.min(view.answered.filter((item) => item.points > 0).length + 1, 6), k: 0 });
      else son("fallo", { k: 0 });
      setReveal({ choice, right: outcome.right, points: outcome.points, elapsedMs: outcome.elapsedMs, rival: outcome.rival ?? null });
      if (outcome.rival) setRivalSeen((seen) => [...seen.slice(0, view.index), outcome.rival!]);
      setView((current) => ({ ...outcome.view, question: current.question }));
    } catch {
      showActionError({ title: "Sin conexión", description: "Tu duelo sigue guardado. Vuelve a intentarlo." });
      // The clock is at zero and will not ring again: ask until there is a connection.
      if (choice === -1) retry.current = window.setTimeout(() => void answerRef.current(-1), OFFLINE_RETRY_MS);
    } finally {
      answering.current = false;
      setPending(false);
    }
  };

  const answerRef = useRef(answer);
  useEffect(() => {
    answerRef.current = answer;
  });

  // The visible clock: mirrors the server's time; at zero it sends «no answer».
  useEffect(() => {
    if (deadline.current == null || reveal) return;
    const tick = window.setInterval(() => {
      const left = Math.max(0, deadline.current! - Date.now());
      setMsLeft(left);
      const second = Math.ceil(left / 1000);
      if (second !== beaten.current && second > 0) {
        if (beaten.current != null) son("latido", { secs: second, racha: second <= 5 ? 4 : 1 });
        beaten.current = second;
      }
      if (left === 0) {
        window.clearInterval(tick);
        void answer(-1);
      }
    }, 200);
    return () => window.clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restarts per question only
  }, [view.question?.prompt, reveal]);

  const ask = async () => {
    setPending(true);
    try {
      const next = await askTriviaQuestion(view.partidaId, view.index);
      if (!next) return;
      dismissErrorToasts();
      setReveal(null);
      beaten.current = null;
      setView(next);
      if (view.index === 0) son("turno", { k: 0 });
      deadline.current = next.msLeft != null ? Date.now() + next.msLeft : null;
      setMsLeft(next.msLeft);
    } catch {
      showActionError({ title: "Sin conexión", description: "Revisa tu conexión y vuelve a intentarlo." });
    } finally {
      setPending(false);
    }
  };

  const finished = view.finished;

  const rivalScore = rivalSeen.reduce((sum, item) => sum + item.points, 0);
  const question = view.question;
  const number = Math.min(view.index + (reveal ? 0 : 1), view.total);
  const left = Math.ceil((msLeft ?? 0) / 1000);
  const hit = reveal != null && reveal.points > 0;
  const rivalCritter = critterDe(rival?.name ?? "");
  const rivalHit = (reveal?.rival?.points ?? 0) > 0;
  const estado = finished ? "fin" : question ? (reveal ? "contestada" : "pregunta") : "espera";

  return (
    <Juego className="jg-trivia" data-trivia={estado} data-estado={reveal ? (hit ? "acierto" : "fallo") : undefined}>
      <Elenco critters={rival ? [0, rivalCritter] : [0]} />
      <div className="jg-trivia-fondo" aria-hidden="true">
        {question?.posterPath ? (
          <div key={question.posterPath} className="jg-aparece">
            <PosterImage name="" posterPath={question.posterPath} ratio="fill" responsive sizes="100vw" priority />
          </div>
        ) : null}
        <i />
      </div>
      <Encabezado titulo="Duelo de trivia" volver={DUELOS_PATH} volverLabel="Salir del duelo" derecha={`Pregunta ${number} de ${view.total}`} sonido />
      <main className="jg-trivia-juego">
        <ol className="jg-trivia-marcador" aria-label="Marcador">
          <li data-lado="yo">
            <Monstruito critter={0} seat={0} gesto={reveal ? (hit ? "ok" : "no") : "n"} />
            <span>Tú</span>
            <b key={view.score} className="jg-sf jg-num jg-golpe" data-trivia="mis-puntos">
              {view.score}
            </b>
          </li>
          {rival ? (
            <li data-lado="rival">
              <b key={rivalScore} className="jg-sf jg-num jg-golpe">
                {rivalSeen.length ? rivalScore : 0}
              </b>
              <span>{rival.name}</span>
              <Monstruito critter={rivalCritter} seat={1} gesto={reveal?.rival ? (rivalHit ? "ok" : "no") : "n"} />
            </li>
          ) : (
            <li data-lado="nadie">
              <span>Juegas primero</span>
            </li>
          )}
        </ol>

        {question ? (
          <>
            <div
              className="jg-trivia-reloj"
              role="timer"
              aria-label={reveal ? undefined : `${left} segundos`}
              data-urgente={!reveal && left <= 5 ? "true" : undefined}
              data-late={reveal ? undefined : left % 2 ? "a" : "b"}
              data-tono={reveal ? (hit ? "ganado" : "perdido") : undefined}
            >
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="45" />
                {reveal ? null : <circle className="jg-medidor-arco" cx="50" cy="50" r="45" strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, (msLeft ?? 0) / TRIVIA_MS)))} />}
              </svg>
              {hit ? <i className="jg-anillo" aria-hidden="true" /> : null}
              <b className="jg-sf jg-num">{reveal ? (hit ? `+${reveal.points}` : "0") : left}</b>
            </div>
            <h2 className="jg-sf jg-trivia-pregunta" data-largo={question.prompt.length > 48 ? "true" : undefined}>
              {question.prompt}
            </h2>
            <p className="jg-trivia-dice" aria-live="polite">
              {reveal ? (
                <>
                  {reveal.choice === -1 ? "Se acabó el tiempo. " : hit ? `En ${Math.max(1, Math.round(reveal.elapsedMs / 1000))} s. ` : ""}
                  {reveal.rival && rival ? (rivalHit ? `${rival.name} acertó, +${reveal.rival.points}` : `${rival.name} falló`) : ""}
                </>
              ) : null}
            </p>
            <ul className="jg-opciones-trivia" aria-label="Opciones">
              {question.options.map((choice, index) => {
                const isRight = reveal?.right === index;
                const isMine = reveal?.choice === index;
                const tono = reveal ? (isRight ? "bien" : isMine ? "mal" : "nada") : undefined;
                return (
                  <li key={`${choice.label}-${index}`}>
                    <button type="button" onClick={() => answer(index)} disabled={pending || reveal != null} className={cn("jg-press", tono === "bien" && "jg-golpe", tono === "mal" && "jg-sacude")} data-opcion={index} data-tono={tono}>
                      <ol aria-hidden="true">
                        <Boleto>{KEYS[index]}</Boleto>
                      </ol>
                      <span>{choice.label}</span>
                      {reveal?.rival?.choice === index && rival ? <Monstruito critter={rivalCritter} seat={1} gesto={rivalHit ? "ok" : "no"} className="jg-trivia-rival" /> : null}
                      {isRight ? <em>Correcta</em> : isMine ? <em>Tu respuesta</em> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : !finished ? (
          <div className="jg-trivia-intro jg-sube" data-trivia="intro">
            <h2 className="jg-sf">{view.index === 0 ? "Cinco preguntas, las mismas para los dos" : `Vas en la ${view.index + 1} de ${view.total}`}</h2>
            <p>Cada una dura {TRIVIA_SECONDS} segundos desde que aparece. Entre más rápido aciertes, más puntos.</p>
            {view.answered.length > 0 ? (
              <Tira results={view.answered.map((item) => item.points > 0)} total={view.total} label={`${view.answered.filter((item) => item.points > 0).length} aciertos en ${view.answered.length} de ${view.total}`} />
            ) : null}
          </div>
        ) : null}

        <footer className="jg-trivia-pie">
          {finished ? (
            // The last answer stays on screen a moment, then the server-rendered result takes over.
            <p aria-live="polite">
              <AbreResultado ms={reveal ? 2400 : 0}>Contando tus puntos…</AbreResultado>
            </p>
          ) : !question || reveal ? (
            <button type="button" onClick={ask} disabled={pending} className="jg-cristal jg-press" data-trivia="siguiente">
              {pending ? "Abriendo…" : view.index === 0 && !reveal ? "Empezar" : reveal ? "Siguiente pregunta" : "Seguir"}
            </button>
          ) : null}
        </footer>
      </main>
    </Juego>
  );
};
