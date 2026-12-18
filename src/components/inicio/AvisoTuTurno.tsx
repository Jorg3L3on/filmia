import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Aviso } from "@/lib/inicio/hoy";
import type { RetoJuegoId } from "@/lib/juegos/retos/core";
import { focusRing } from "@/lib/ui";

const RING_R = 24;
const RING_LENGTH = 2 * Math.PI * RING_R;

/** The game's mark on the badge: a chevron pair, a question mark or a heart. */
const JuegoMarca = ({ juego }: { juego: RetoJuegoId }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="size-3.5" aria-hidden="true">
    {juego === "mayor" ? <path d="M7 10l5-5 5 5M7 14l5 5 5-5" /> : juego === "trivia" ? <path d="M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 17h.01" /> : <path d="M12 20s-7-4.4-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 15.6 12 20 12 20z" />}
  </svg>
);

/** The rival's initial inside a ring that empties with the 48 hours, and the game's badge. */
const Anillo = ({ initial, fraction, juego, lit }: { initial: string; fraction: number; juego: RetoJuegoId; lit: boolean }) => (
  <span className="relative grid size-14 shrink-0 place-items-center" aria-hidden="true">
    <svg viewBox="0 0 56 56" className="absolute inset-0 size-full -rotate-90">
      <circle cx="28" cy="28" r={RING_R} fill="none" strokeWidth="3" className="stroke-white/10" />
      <circle
        cx="28"
        cy="28"
        r={RING_R}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH * (1 - fraction)}
        className={lit ? "stroke-accent" : "stroke-fog"}
      />
    </svg>
    <span className={cn("text-lg font-semibold", lit ? "text-paper" : "text-fog")}>{initial}</span>
    <span className={cn("absolute -bottom-0.5 -right-0.5 grid size-6 place-items-center rounded-full border-2 border-canvas", lit ? "bg-accent text-ink" : "bg-surface text-fog")}>
      <JuegoMarca juego={juego} />
    </span>
  </span>
);

/** Ten small points, `puntos` of them lit. */
const Puntos = ({ puntos, lit }: { puntos: number; lit: boolean }) => (
  <span className="flex gap-[3px]" aria-hidden="true">
    {Array.from({ length: 10 }, (_, index) => (
      <span key={index} className={cn("size-[5px] rounded-full", index < puntos ? (lit ? "bg-accent" : "bg-fog") : "bg-white/15")} />
    ))}
  </span>
);

const boxClass = "flex items-center gap-3 rounded-3xl border p-3.5";

/**
 * The notice under the marquee (FIL-I85-2): a reto waiting for you, one waiting for the rival
 * (gray, no button), or today's tanda. Nothing pending, nothing drawn.
 */
export const AvisoTuTurno = ({ aviso }: { aviso: Aviso | null }) => {
  if (!aviso) return null;
  if (aviso.kind === "tanda") {
    return (
      <section aria-label="La tanda de hoy" data-inicio="aviso" data-aviso="tanda" className={cn(boxClass, "border-accent/30 bg-surface")}>
        <span className="grid size-14 shrink-0 place-items-center rounded-full border border-accent/40 bg-accent/10 font-serif text-2xl italic text-accent" aria-hidden="true">
          5
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">{aviso.eyebrow}</p>
          <p className="truncate text-base font-semibold text-paper">{aviso.title}</p>
          <p className="truncate text-sm text-fog">{aviso.line}</p>
        </div>
        <Link href={aviso.href} className={cn("inline-flex h-10 shrink-0 items-center rounded-full bg-paper px-4 text-sm font-semibold text-ink", focusRing)}>
          {aviso.boton}
        </Link>
      </section>
    );
  }
  const lit = aviso.kind === "turno";
  return (
    <section
      aria-label={lit ? "Tu turno" : "Esperando al rival"}
      data-inicio="aviso"
      data-aviso={aviso.kind}
      className={cn(boxClass, lit ? "border-accent/30 bg-surface" : "border-line bg-surface/60")}
    >
      <Anillo initial={aviso.initial} fraction={aviso.fraction} juego={aviso.juego} lit={lit} />
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-[11px] font-semibold uppercase tracking-[0.16em]", lit ? "text-accent" : "text-fog")}>{aviso.eyebrow}</p>
        <p className={cn("truncate text-base font-semibold", lit ? "text-paper" : "text-fog")}>{aviso.title}</p>
        <p className="mt-1 flex items-center gap-2 text-sm text-fog tabular-nums">
          <span className="shrink-0">{aviso.puntosLabel}</span>
          <Puntos puntos={aviso.puntos} lit={lit} />
        </p>
      </div>
      {aviso.kind === "turno" ? (
        <Link href={aviso.href} className={cn("inline-flex h-10 shrink-0 items-center rounded-full bg-paper px-4 text-sm font-semibold text-ink", focusRing)}>
          {aviso.boton}
        </Link>
      ) : null}
    </section>
  );
};
