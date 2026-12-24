"use client";

import { useEffect, useRef, useState } from "react";
import { isUrgent, ringFraction, secondsLeft } from "@/lib/juegos/timer-ring";
import { usePrefersReducedMotion } from "@/lib/motion";

const RADIUS = 21;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

type ClockInput = {
  seconds: number;
  resetKey: string;
  paused?: boolean;
  onTick?: () => void;
  /** Time that already ran when this play first shows (FIL-I73-4). */
  startElapsedMs?: number;
  /** Called once when the clock reaches zero. */
  onDone?: () => void;
  /** Every new second while it runs, with the seconds left: the heartbeat (FIL-I96). */
  onSecond?: (left: number) => void;
};

/**
 * The play clock itself (FIL-I73-2): time is taken from the start moment, never from counted ticks;
 * `paused` stops it. It restarts whenever `resetKey` changes (a new play), from `startElapsedMs` (a
 * reloaded play keeps what already ran); `onTick` fires once per second in the last 3 s and `onDone`
 * once per play at zero. Answers the milliseconds that ran for this play.
 */
export const usePlayClock = ({ seconds, resetKey, paused = false, onTick, startElapsedMs = 0, onDone, onSecond }: ClockInput): number => {
  const [reading, setReading] = useState({ key: resetKey, ms: startElapsedMs });
  const clock = useRef({ key: resetKey, base: startElapsedMs, since: null as number | null });
  const ticked = useRef<number | null>(null);
  const done = useRef<string | null>(null);
  const tick = useRef(onTick);
  const finish = useRef(onDone);
  const beat = useRef(onSecond);
  const beaten = useRef<number | null>(null);
  useEffect(() => {
    tick.current = onTick;
    finish.current = onDone;
    beat.current = onSecond;
  });

  useEffect(() => {
    if (seconds <= 0) return;
    const c = clock.current;
    if (c.key !== resetKey) {
      clock.current = { key: resetKey, base: startElapsedMs, since: null };
      ticked.current = null;
      beaten.current = null;
    }
    const now = () => performance.now();
    const state = clock.current;
    if (!paused) state.since = now();
    let frame = 0;
    const read = () => state.base + (state.since == null ? 0 : now() - state.since);
    const loop = () => {
      const ms = read();
      setReading({ key: resetKey, ms });
      const second = secondsLeft(ms, seconds);
      if (second !== beaten.current) {
        if (beaten.current !== null && second > 0) beat.current?.(second);
        beaten.current = second;
      }
      if (isUrgent(ms, seconds)) {
        const left = secondsLeft(ms, seconds);
        if (ticked.current !== left) {
          ticked.current = left;
          tick.current?.();
        }
      }
      if (ms < seconds * 1000) frame = requestAnimationFrame(loop);
      else if (done.current !== resetKey) {
        done.current = resetKey;
        finish.current?.();
      }
    };
    loop();
    return () => {
      cancelAnimationFrame(frame);
      // Pausing (or leaving) keeps what already ran.
      if (state.since != null) {
        state.base += now() - state.since;
        state.since = null;
      }
    };
    // startElapsedMs only seeds a new play; a later change of it must not restart the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds, resetKey, paused]);

  return reading.key === resetKey ? reading.ms : startElapsedMs;
};

/**
 * A play clock ring (FIL-I73-2), used by Mayor o menor's streak and challenges. It empties over
 * `seconds`, turns red and beats in the last 3 s, and calls `onTick` once per second there (the caller
 * plays the sound). With reduced motion it only changes colour. `seconds` 0 («Sin tiempo») renders nothing.
 */
export const TimerRing = ({
  seconds,
  resetKey,
  paused = false,
  onTick,
  startElapsedMs = 0,
  onDone,
  className,
}: ClockInput & { className?: string }) => {
  const reduced = usePrefersReducedMotion();
  const shown = usePlayClock({ seconds, resetKey, paused, onTick, startElapsedMs, onDone });
  if (seconds <= 0) return null;
  const urgent = isUrgent(shown, seconds);
  const left = secondsLeft(shown, seconds);
  return (
    <div
      className={["grupo-timer", className].filter(Boolean).join(" ")}
      role="timer"
      aria-label={`${seconds} segundos por jugada`}
      data-grupo="timer"
      data-urgent={urgent ? "true" : undefined}
      data-paused={paused ? "true" : undefined}
      data-reduced={reduced ? "true" : undefined}
    >
      <svg viewBox="0 0 48 48" className="grupo-timer-svg size-12" aria-hidden>
        <circle cx="24" cy="24" r={RADIUS} fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth="3" />
        <circle
          cx="24"
          cy="24"
          r={RADIUS}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - ringFraction(shown, seconds))}
          transform="rotate(-90 24 24)"
        />
      </svg>
      <b>{left}</b>
    </div>
  );
};
