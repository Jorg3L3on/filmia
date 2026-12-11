"use client";

import { useEffect, useRef, useState } from "react";
import { isUrgent, ringFraction, secondsLeft } from "@/lib/juegos/timer-ring";
import { usePrefersReducedMotion } from "@/lib/motion";

const RADIUS = 21;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * A play clock ring (FIL-I73-2), reusable by any Mayor o menor mode. It empties over `seconds`, turns
 * red and beats in the last 3 s, and calls `onTick` once per second there (the caller plays the sound).
 * `onExpire` fires once when the clock reaches zero (never while paused, never again for the same play).
 * Time is taken from the start moment, never from counted ticks; `paused` stops the clock. It restarts
 * whenever `resetKey` changes (a new play). With reduced motion it only changes colour. `seconds` 0
 * («Sin tiempo») renders nothing.
 */
export const TimerRing = ({
  seconds,
  resetKey,
  paused = false,
  onTick,
  onExpire,
  className,
}: {
  seconds: number;
  resetKey: string;
  paused?: boolean;
  onTick?: () => void;
  onExpire?: () => void;
  className?: string;
}) => {
  const reduced = usePrefersReducedMotion();
  const [reading, setReading] = useState({ key: resetKey, ms: 0 });
  const clock = useRef({ key: resetKey, base: 0, since: null as number | null });
  const ticked = useRef<number | null>(null);
  const tick = useRef(onTick);
  const expire = useRef(onExpire);
  const expired = useRef<string | null>(null);
  useEffect(() => {
    tick.current = onTick;
    expire.current = onExpire;
  });

  useEffect(() => {
    if (seconds <= 0) return;
    const c = clock.current;
    if (c.key !== resetKey) {
      clock.current = { key: resetKey, base: 0, since: null };
      ticked.current = null;
      expired.current = null;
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
      else if (expired.current !== resetKey) {
        expired.current = resetKey;
        expire.current?.();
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
  }, [seconds, resetKey, paused]);

  if (seconds <= 0) return null;
  const shown = reading.key === resetKey ? reading.ms : 0;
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
