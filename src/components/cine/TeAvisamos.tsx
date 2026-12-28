"use client";

import Link from "next/link";
import { useCineActions } from "@/components/cine/CineActions";
import { CineIcon } from "@/components/cine/CineUi";
import { PUSH_SETTINGS_HREF, seekPushSettings } from "@/components/cine/usePushHere";
import type { CineFilm } from "@/lib/cine";
import { alertLine } from "@/lib/cine-visible-alert";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/**
 * Under an upcoming film: «Te avisamos», or «Enciende los avisos» when this device has them off.
 * `link` makes the second one a way to the switch (not inside a card that is a link already).
 */
export const TeAvisamos = ({ film, link = false, className }: { film: CineFilm; link?: boolean; className?: string }) => {
  const { statusOf, push } = useCineActions();
  const status = statusOf(film);
  const line = alertLine({ saved: status === "watchlist", watched: status === "watched", push });
  const look = cn("inline-flex items-center gap-1.5 text-sm font-medium leading-[1.286] text-[#e6e9ec]", push === null && "invisible", className);
  const body = (
    <>
      {line.bell ? <CineIcon name="bell" className="size-3.5" /> : null} {line.text}
    </>
  );
  return link && line.settings ? (
    <Link href={PUSH_SETTINGS_HREF} onClick={seekPushSettings} className={cn(look, "min-h-11 underline decoration-white/35 underline-offset-4", focusRing)}>
      {body}
    </Link>
  ) : (
    <span className={look}>{body}</span>
  );
};
