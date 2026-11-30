"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { recordSesionEvents } from "@/app/actions/sesion";
import {
  askedDials,
  buildPool,
  inPlay,
  nextQuestion,
  orderOf,
  scoresAfter,
  threeBets,
  undo as undoAt,
  type SessionCandidate,
  type Side,
  type Step,
} from "@/lib/sesion/engine";
import type { SessionEventInput } from "@/lib/sesion/events";
import { reasonFor } from "@/lib/sesion/reasons";
import type { ShelfTitle } from "@/lib/sesion/titles";

/**
 * FIL-I65-5 · one Para ti session in the browser: the candidates the page received, the context
 * chips (platforms, kind, time), the steps the person took and everything the engine derives from
 * them. Every answer is arithmetic here: no network request reorders anything. Events are sent in
 * small batches, fire and forget.
 */

export type Kind = "all" | "MOVIE" | "SERIES";
export type Context = { onlyMine: boolean; kind: Kind; maxMinutes: number | null };

/** Questions in a round of Adivina. */
export const ROUND = 5;
const FLUSH_MS = 2000;

const randomId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => (byte % 36).toString(36)).join("");

export const toShelfTitle = (candidate: SessionCandidate, reason: string | null): ShelfTitle => ({
  catalogId: candidate.id,
  tmdbId: candidate.tmdbId,
  kind: candidate.kind,
  name: candidate.name,
  year: candidate.year,
  posterPath: candidate.posterPath,
  posterAmbient: candidate.posterAmbient,
  runtimeMinutes: candidate.runtimeMinutes,
  imdbRating: candidate.imdbRating,
  rtScore: candidate.rtScore,
  platform: candidate.platform,
  affinity: null,
  reason,
});

export const useSesion = (all: readonly SessionCandidate[], initial: { context: Context; steps: Step[] }) => {
  const [context, setContext] = useState<Context>(initial.context);
  const [steps, setSteps] = useState<Step[]>(initial.steps);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());

  const pool = useMemo(
    () =>
      buildPool(
        all.filter(
          (candidate) =>
            !removed.has(candidate.id) &&
            (!context.onlyMine || candidate.onMine) &&
            (context.kind === "all" || candidate.kind === context.kind) &&
            (context.maxMinutes == null || candidate.runtimeMinutes == null || candidate.runtimeMinutes <= context.maxMinutes),
        ),
      ),
    [all, context, removed],
  );
  const scores = useMemo(() => scoresAfter(pool, steps), [pool, steps]);
  const order = useMemo(() => orderOf(scores), [scores]);
  const question = useMemo(() => nextQuestion(pool, steps, scores), [pool, steps, scores]);
  const bets = useMemo(() => threeBets(pool, scores), [pool, scores]);
  const asked = useMemo(() => askedDials(steps).size, [steps]);
  const playing = useMemo(() => inPlay(scores), [scores]);

  const sessionId = useRef<string>("");
  const queue = useRef<SessionEventInput[]>([]);
  const timer = useRef(0);
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const batch = queue.current.splice(0, queue.current.length);
    if (batch.length === 0 || !sessionId.current) return;
    void recordSesionEvents(sessionId.current, batch).catch(() => null);
  }, []);
  const log = useCallback(
    (event: SessionEventInput) => {
      queue.current.push(event);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, FLUSH_MS);
    },
    [flush],
  );
  useEffect(() => {
    sessionId.current = randomId();
    const hide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      flush();
    };
  }, [flush]);

  const positionOf = useCallback((id: string) => order.findIndex((at) => pool.candidates[at]!.id === id) + 1, [order, pool]);

  const answer = useCallback(
    (side: Side | "skip") => {
      if (!question) return;
      log({ kind: side === "skip" ? "skip" : "answer", dial: question.dial, side: side === "skip" ? undefined : side });
      setSteps((current) => [
        ...current,
        side === "skip" ? { kind: "skip", dial: question.dial } : { kind: "answer", dial: question.dial, split: question.split, side },
      ]);
    },
    [question, log],
  );

  const undoStep = useCallback(
    (at: number) => {
      const step = steps[at];
      if (!step) return;
      log({ kind: "undo", dial: "dial" in step ? step.dial : undefined, key: step.kind === "react" ? step.id : undefined });
      setSteps((current) => undoAt(current, at));
    },
    [steps, log],
  );

  const react = useCallback(
    (id: string, more: boolean) => {
      log({ kind: "reaction", key: id, side: more ? "more" : "less", position: positionOf(id) });
      setSteps((current) => [...current, { kind: "react", id, more }]);
    },
    [log, positionOf],
  );

  const applySteps = useCallback((added: Step[]) => setSteps((current) => [...current, ...added]), []);
  const reset = useCallback(() => setSteps([]), []);
  const remove = useCallback((id: string) => setRemoved((current) => new Set(current).add(id)), []);
  const restore = useCallback(
    (id: string) =>
      setRemoved((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      }),
    [],
  );

  const titleAt = useCallback((index: number, betKind?: Parameters<typeof reasonFor>[3]) => toShelfTitle(pool.candidates[index]!, reasonFor(pool, index, steps, betKind)), [pool, steps]);

  return {
    context,
    setContext,
    steps,
    pool,
    scores,
    order,
    question,
    bets,
    asked,
    playing,
    answer,
    undoStep,
    react,
    applySteps,
    reset,
    remove,
    restore,
    titleAt,
    log,
    positionOf,
  };
};

export type Sesion = ReturnType<typeof useSesion>;
