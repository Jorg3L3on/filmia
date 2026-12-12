"use client";

import { useEffect, useRef, useState } from "react";
import { isUrgent, ringFraction, ringTickAngles, secondsLeft, tickSpent } from "@/lib/juegos/timer-ring";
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
};

/**
 * The play clock itself (FIL-I73-2): time is taken from the start moment, never from counted ticks;
 * `paused` stops it. It restarts whenever `resetKey` changes (a new play), from `startElapsedMs` (a
 * reloaded play keeps what already ran); `onTick` fires once per second in the last 3 s and `onDone`
 * once per play at zero. Answers the milliseconds that ran for this play.
 */
const usePlayClock = ({ seconds, resetKey, paused = false, onTick, startElapsedMs = 0, onDone }: ClockInput): number => {
  const [reading, setReading] = useState({ key: resetKey, ms: startElapsedMs });
  const clock = useRef({ key: resetKey, base: startElapsedMs, since: null as number | null });
  const ticked = useRef<number | null>(null);
  const done = useRef<string | null>(null);
  const tick = useRef(onTick);
  const finish = useRef(onDone);
  useEffect(() => {
    tick.current = onTick;
    finish.current = onDone;
  });

  useEffect(() => {
    if (seconds <= 0) return;
    const c = clock.current;
    if (c.key !== resetKey) {
      clock.current = { key: resetKey, base: startElapsedMs, since: null };
      ticked.current = null;
    }
    const now = () => performance.now();
    const state = clock.current;
    if (!paused) state.since = now();
    let frame = 0;
    const read = () => state.base + (state.since == null ? 0 : now() - state.since);
    const loop = () => {
      const ms = read();
      setReading({ key: resetKey, ms });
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

/** The pot clock's drawing: the pot is the circle of radius 50 in a 132 box (FIL-I74-3). */
const POT_BOX = 132;
const POT_CENTER = POT_BOX / 2;
const POT_RADIUS = 55;
const POT_CIRCUMFERENCE = 2 * Math.PI * POT_RADIUS;

/**
 * The bote is the clock (FIL-I74-3), for Mayor o menor en grupo only: a thick ring with one mark per
 * second around the pot, emptying clockwise, and the seconds left inside the pot. It goes inside the
 * pot's circle (`.grupo-orb`), which it overflows on every side. In the last 3 s it turns red and tells
 * the table through `onUrgent`, which makes the pot beat and tints the turn's light. `seconds` 0 («Sin
 * tiempo») renders nothing, so only the pot shows.
 */
export const PotClock = ({
  seconds,
  resetKey,
  paused = false,
  onTick,
  onDone,
  onUrgent,
}: ClockInput & { onUrgent?: (urgent: boolean) => void }) => {
  const shown = usePlayClock({ seconds, resetKey, paused, onTick, onDone });
  const urgent = isUrgent(shown, seconds);
  const told = useRef(onUrgent);
  useEffect(() => {
    told.current = onUrgent;
  });
  useEffect(() => {
    told.current?.(urgent);
  }, [urgent]);
  // Leaving the play (an answer, the reveal) leaves the table calm.
  useEffect(() => () => told.current?.(false), []);

  if (seconds <= 0) return null;
  const left = secondsLeft(shown, seconds);
  return (
    <>
      <svg
        viewBox={`0 0 ${POT_BOX} ${POT_BOX}`}
        className="grupo-clock-ring"
        aria-hidden
        data-grupo="reloj"
        data-urgent={urgent ? "true" : undefined}
        data-paused={paused ? "true" : undefined}
      >
        <circle cx={POT_CENTER} cy={POT_CENTER} r={POT_RADIUS} className="grupo-clock-track" />
        <circle
          cx={POT_CENTER}
          cy={POT_CENTER}
          r={POT_RADIUS}
          className="grupo-clock-arc"
          strokeDasharray={POT_CIRCUMFERENCE}
          strokeDashoffset={POT_CIRCUMFERENCE * (1 - ringFraction(shown, seconds))}
          transform={`rotate(-90 ${POT_CENTER} ${POT_CENTER})`}
        />
        {ringTickAngles(seconds).map((angle, index) => (
          <line
            key={angle}
            x1={POT_CENTER}
            y1={POT_CENTER - POT_RADIUS - 6}
            x2={POT_CENTER}
            y2={POT_CENTER - POT_RADIUS - 10}
            className="grupo-clock-tick"
            data-spent={tickSpent(index, shown, seconds) ? "true" : undefined}
            transform={`rotate(${angle} ${POT_CENTER} ${POT_CENTER})`}
          />
        ))}
      </svg>
      <em className="grupo-clock-s" aria-hidden data-grupo="segundos">
        {left} s
      </em>
    </>
  );
};
