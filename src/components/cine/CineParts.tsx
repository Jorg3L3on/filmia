import { BackDisc } from "@/components/PageHeader";
import type { CSSProperties, ReactNode } from "react";
import { CineHeading } from "@/components/cine/CineUi";
import { FadeRail } from "@/components/cine/FadeRail";
import { ticketStub } from "@/lib/cine-core";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** Slow-blinking marquee lights (off with prefers-reduced-motion). */
export const MarqueeBulbs = ({ count = 9, className }: { count?: number; className?: string }) => (
  <div className={cn("cine-bulbs", className)} aria-hidden="true">
    {Array.from({ length: count }, (_, index) => (
      <span key={index} className="cine-bulb" style={{ "--bulb": index % 3 } as CSSProperties} />
    ))}
  </div>
);

/** Cine's links are white; the accent stays for dates, rings and progress (FIL-100). */
export const cineLinkClass = cn(
  "inline-flex min-h-11 items-center gap-1 whitespace-nowrap text-sm font-medium text-[#e6e9ec] hover:text-white",
  focusRing,
);

/** The top of Cine's sub-pages: the same title as Cine, with the way back. */
export const CineHeader = ({ title, subtitle, backHref }: { title: string; subtitle: string; backHref: string }) => (
  <header className="flex items-start gap-3">
    <BackDisc href={backHref} label="Volver a Cine" />
    <div className="min-w-0 pt-1">
      {/* Never wider than the screen, however large the reader's letters are. */}
      <h1 className="font-serif text-[min(2.125rem,calc((100vw-5.5rem)/6.9))] font-semibold leading-[1.05] tracking-[-0.02em] text-paper lg:text-[44px]">{title}</h1>
      <p className="mt-1.5 text-sm text-[#dfe3e7] lg:text-[15px]">{subtitle}</p>
    </div>
  </header>
);

/** A section of the sub-pages, with Cine's own heading. */
export const CineSection = ({ id, title, aside, children }: { id: string; title: string; aside?: string; children: ReactNode }) => (
  <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20 space-y-4">
    <CineHeading id={`${id}-h`} title={title} aside={aside} />
    {children}
  </section>
);

/** «JUE 22» on a ticket stub. */
export const TicketStub = ({ day, className }: { day: string; className?: string }) => {
  const stub = ticketStub(day);
  return (
    <span className={cn("cine-stub", className)}>
      <span className="text-sm font-semibold leading-[18px] text-[#dfe3e7]">{stub.weekday}</span>
      <span className="font-serif text-[1.75rem] font-semibold leading-none tabular-nums">{stub.day}</span>
    </span>
  );
};

/** «8 estrenos» under a week's stub. */
export const weekCountLabel = (count: number) => `${count} ${count === 1 ? "estreno" : "estrenos"}`;

/** A horizontal poster rail sized for Cine (≈3 posters on a phone), edges fading where more hides. */
export const CineRail = ({ label, children }: { label: string; children: ReactNode }) => (
  <FadeRail
    label={label}
    className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 pb-1 touch-pan-x sm:gap-4"
  >
    {children}
  </FadeRail>
);

export const railItemClass = "w-[30vw] max-w-[9.5rem] shrink-0 snap-start sm:w-[9.5rem]";

/** A poster-shaped hole for empty sections. */
export const GhostPoster = ({ className }: { className?: string }) => (
  <div
    aria-hidden="true"
    className={cn("aspect-[2/3] rounded-poster border border-dashed border-white/15 bg-white/[0.02]", className)}
  />
);

/** The daily cron runs at 10:00 UTC: four in the morning in Mexico City. */
export const CINE_UPDATE_HOUR_LABEL = "Se actualiza a las 4:00";

/** «Actualizado hace 3 h · Se actualiza a las 4:00» when the cron missed a run (P8: text only, Jorge 21 oct). */
export const StaleNotice = ({ label }: { label: string }) => (
  <p className="flex items-center gap-2 text-sm text-[#c4cad1]" role="status">
    <span>{label}</span>
    <span aria-hidden="true">·</span>
    <span>{CINE_UPDATE_HOUR_LABEL}</span>
  </p>
);
