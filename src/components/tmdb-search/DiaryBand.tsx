"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import { diaryDayLabel } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

/**
 * Diario mode made visible (FIL-I22-3): the day being logged, under the chips,
 * with ✕ back to the same search outside Diario. Clear glass; the words wrap, never cut.
 */
export const DiaryBand = ({ date, exitHref }: { date: string | null; exitHref: string }) => (
  <div role="status" data-diary-band className="vidrio-panel flex items-center gap-2.5 rounded-[1.375rem] py-1.5 pr-1 pl-4 text-sm text-paper">
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5 9.5-10" />
    </svg>
    <p className="min-w-0 flex-1 leading-5">
      <span className="block font-semibold">Diario · {diaryDayLabel(date)}</span>
      <span className="block text-paper/75">Toca el check y queda en ese día.</span>
    </p>
    <Link
      href={exitHref}
      aria-label="Salir del modo Diario"
      className={cn("press-scale flex size-11 shrink-0 items-center justify-center rounded-full text-paper hover:bg-white/10", focusRing)}
    >
      <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </Link>
  </div>
);
