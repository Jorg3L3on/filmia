"use client";

import Link from "next/link";
import { HitArea } from "@/components/HitArea";
import { useState } from "react";
import { HorariosSheet } from "@/components/cine/HorariosSheet";
import { PUSH_SETTINGS_HREF, seekPushSettings, usePushHere } from "@/components/cine/usePushHere";
import { TURN_ON_ALERTS } from "@/lib/cine-visible-alert";
import { premiereWeekdayLabel } from "@/lib/cine-alerts";
import { formatShortDay, ticketStub } from "@/lib/cine-core";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

type CinemaChipProps = {
  release: { status: "now" | "upcoming"; mxReleaseDate: string };
  /** The film is in Quiero ver: the «Llega a cines» push will fire, say so. */
  inWatchlist: boolean;
  today: string;
  titleName: string;
};

/**
 * The cinema in the ficha hero (FIL-I23-3), next to «Tráiler»: «● En cines · Horarios ›» opens a
 * sheet with the two chains' carteleras (no city, no showtimes: FIL-I17); before the premiere
 * the chip says «Llega el jue 22 oct» and, with the film in Quiero ver, «Te avisamos el jueves» (or how to turn the notices on).
 */
export const CinemaChip = ({ release, inWatchlist, today, titleName }: CinemaChipProps) => {
  const [open, setOpen] = useState(false);
  const push = usePushHere();

  if (release.status === "upcoming") {
    return (
      <>
        <span className="vidrio inline-flex h-8 items-center px-3 text-sm font-semibold">
          Llega el {ticketStub(release.mxReleaseDate).weekday.toLowerCase()} {formatShortDay(release.mxReleaseDate)}
        </span>
        {inWatchlist ? (
          push === false ? (
            <Link href={PUSH_SETTINGS_HREF} onClick={seekPushSettings} className={cn("vidrio vidrio-toque inline-flex h-8 items-center gap-1.5 px-3 text-sm font-semibold", focusRing)}>
              <BellGlyph />
              {TURN_ON_ALERTS}
            </Link>
          ) : (
            <span className={cn("vidrio inline-flex h-8 items-center gap-1.5 px-3 text-sm font-semibold", push === null && "invisible")}>
              <BellGlyph />
              Te avisamos {premiereWeekdayLabel(release.mxReleaseDate, today)}
            </span>
          )
        ) : null}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={cn(
          "vidrio press-scale inline-flex h-8 items-center gap-1.5 pl-3 pr-2.5 text-sm font-semibold",
          focusRing,
        )}
      >
        <span className="size-1.5 rounded-full bg-white" aria-hidden="true" />
        En cines
        <span className="font-normal opacity-70" aria-hidden="true">
          ·
        </span>
        Horarios <span aria-hidden="true">›</span>
        <HitArea />
      </button>

      <HorariosSheet open={open} onClose={() => setOpen(false)} mxReleaseDate={release.mxReleaseDate} titleName={titleName} />
    </>
  );
};

const BellGlyph = () => (
  <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);
