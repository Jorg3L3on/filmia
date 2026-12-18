"use client";

import { useTonightClock } from "@/components/tonight/useTonightClock";
import type { NightEnds } from "@/lib/tonight";
import { dayPartOf, nightEndsLabel } from "@/lib/tonight/time";

/**
 * The line over «Qué ver» on Inicio (FIL-I85-1), by the viewer's clock: at night «Esta noche ·
 * hasta la 01:00», earlier «Para esta noche». Before hydration it keeps its height and says the
 * neutral one, so nothing below it moves.
 */
export const MarquesinaEyebrow = ({ nightEnds }: { nightEnds: NightEnds }) => {
  const now = useTonightClock(nightEnds);
  const night = now ? dayPartOf(now, nightEnds) === "noche" : false;
  const bedtime = now ? nightEndsLabel(now, nightEnds) : null;
  const text = night && bedtime ? `Esta noche · hasta ${bedtime.startsWith("01:") ? "la" : "las"} ${bedtime}` : "Para esta noche";
  return (
    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-tint)]">
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {night ? <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5Z" /> : <><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></>}
      </svg>
      {text}
    </p>
  );
};
