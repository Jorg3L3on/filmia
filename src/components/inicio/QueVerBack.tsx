import Link from "next/link";
import { cn } from "@/lib/cn";
import { focusRing, glassPillClass } from "@/lib/ui";

/** Qué ver's way back: a glass pill «Inicio» at the top left, where the avatar mirrors it at the right. */
export const QueVerBack = () => (
  <Link
    href="/"
    data-que-ver-back
    className={cn(
      glassPillClass,
      "press-scale absolute left-[max(1rem,env(safe-area-inset-left))] top-[calc(env(safe-area-inset-top)+1.375rem)] z-[45] inline-flex h-11 items-center gap-1 border border-white/15 pl-2.5 pr-4 text-sm font-semibold text-paper backdrop-blur-xl sm:hidden",
      focusRing,
    )}
  >
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m15 18-6-6 6-6" />
    </svg>
    Inicio
  </Link>
);
