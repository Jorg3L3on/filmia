"use client";

import { useTonightClock } from "@/components/tonight/useTonightClock";
import type { NightEnds } from "@/lib/tonight";
import { marqueeEyebrow } from "@/lib/inicio/marquee";
import { eyebrowClass } from "@/lib/ui";

/** «Esta noche · hasta las 01:00» by the viewer's clock; «Para esta noche» until it is known and by day. */
export const InicioEyebrow = ({ nightEnds }: { nightEnds: NightEnds }) => {
  const now = useTonightClock(nightEnds);
  return <p className={eyebrowClass}>{marqueeEyebrow(now, nightEnds)}</p>;
};
