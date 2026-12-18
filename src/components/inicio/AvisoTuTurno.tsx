import type { CSSProperties } from "react";
import Link from "next/link";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import type { Aviso } from "@/lib/inicio/hoy";
import type { RetoJuegoId } from "@/lib/juegos/retos/core";
import { focusRing } from "@/lib/ui";

/** The game's mark on the badge: a chevron pair, a question mark or a heart. */
const JuegoMarca = ({ juego }: { juego: RetoJuegoId }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="size-[13px]" aria-hidden="true">
    {juego === "mayor" ? <path d="M7 10l5-5 5 5M7 14l5 5 5-5" /> : juego === "trivia" ? <path d="M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 17h.01" /> : <path d="M12 20s-7-4.4-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 15.6 12 20 12 20z" />}
  </svg>
);

const Reloj = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="size-[13px]" aria-hidden="true">
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4l2.5 2" />
  </svg>
);

/** The rival's initial inside a ring that empties with the 48 hours; the badge says which game, or that you wait. */
const Anillo = ({ initial, fraction, juego, lit }: { initial: string; fraction: number; juego: RetoJuegoId; lit: boolean }) => (
  <span className={cn("inicio-anillo", lit && "is-lit")} style={{ "--pct": `${Math.round(fraction * 100)}%` } as CSSProperties} aria-hidden="true">
    <span className="inicio-anillo-inicial">{initial}</span>
    <span className="inicio-anillo-marca">{lit ? <JuegoMarca juego={juego} /> : <Reloj />}</span>
  </span>
);

/** Ten small points, `puntos` of them lit. */
const Puntos = ({ puntos, lit }: { puntos: number; lit: boolean }) => (
  <span className="flex shrink-0 gap-[3px] max-[359px]:hidden" aria-hidden="true">
    {Array.from({ length: 10 }, (_, index) => (
      <span key={index} className={cn("size-1.5 rounded-full", index < puntos ? (lit ? "bg-accent" : "bg-[var(--reco)]") : "bg-white/[0.18]")} />
    ))}
  </span>
);

/** Five small card outlines: the tanda not dealt yet. */
const Cartas = () => (
  <span className="flex shrink-0 gap-[3px] max-[359px]:hidden" aria-hidden="true">
    {Array.from({ length: 5 }, (_, index) => (
      <span key={index} className="h-[13px] w-[9px] rounded-[3px] border-[1.5px] border-white/40" />
    ))}
  </span>
);

const TILT = ["left-0 top-[5px] -rotate-[9deg]", "left-3 top-px z-[2]", "left-[26px] top-[5px] rotate-[9deg]"];

/** Three of today's cards, fanned; the big italic 5 when there is no poster to show. */
const Mano = ({ posters }: { posters: string[] }) =>
  posters.length === 0 ? (
    <span className="grid size-12 shrink-0 place-items-center rounded-full border border-accent/40 bg-accent/10 font-serif text-2xl italic text-accent" aria-hidden="true">
      5
    </span>
  ) : (
    <span className="relative h-[52px] w-[58px] shrink-0" aria-hidden="true">
      {posters.slice(0, 3).map((posterPath, index) => (
        <span key={`${posterPath}-${index}`} className={cn("absolute h-12 w-8 overflow-hidden rounded-[5px] border border-white/15 shadow-[0_6px_12px_-6px_#000]", TILT[index])}>
          <PosterImage name="" posterPath={posterPath} sizes="32px" tmdbSize="w185" ratio="fill" />
        </span>
      ))}
    </span>
  );

const eyebrowClass = "line-clamp-2 text-[11px] font-semibold uppercase leading-4 tracking-[0.16em]";
const titleClass = "line-clamp-2 text-[0.97rem] font-semibold leading-[1.2] text-paper [overflow-wrap:anywhere]";
const metaClass = "flex min-w-0 items-center gap-2 text-[0.78rem] leading-4 text-[#c9ced4] tabular-nums";

/**
 * The notice under the marquee (FIL-I85-2): a reto waiting for you (lit glass, «Responder»), one
 * waiting for the rival (plain glass, a chevron), or today's tanda. The whole capsule is the link.
 * Nothing pending, nothing drawn.
 */
export const AvisoTuTurno = ({ aviso }: { aviso: Aviso | null }) => {
  if (!aviso) return null;
  const lit = aviso.kind !== "espera";
  return (
    <Link
      href={aviso.href}
      aria-label={aviso.label}
      data-inicio="aviso"
      data-aviso={aviso.kind}
      className={cn("inicio-aviso inicio-enter press-scale", lit && "is-lit", focusRing)}
    >
      {aviso.kind === "tanda" ? <Mano posters={aviso.posters} /> : <Anillo initial={aviso.initial} fraction={aviso.fraction} juego={aviso.juego} lit={lit} />}
      <span className="flex min-w-0 flex-col gap-[3px]">
        <span className={cn(eyebrowClass, lit ? "text-accent" : "text-fog")}>{aviso.eyebrow}</span>
        <span className={titleClass}>{aviso.title}</span>
        <span className={metaClass}>
          {aviso.kind === "tanda" ? <Cartas /> : <Puntos puntos={aviso.puntos} lit={lit} />}
          <span className="truncate">{aviso.kind === "tanda" ? aviso.line : aviso.puntosLabel}</span>
        </span>
      </span>
      {aviso.kind === "espera" ? (
        <span className="grid size-11 shrink-0 place-items-center text-fog" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-5">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </span>
      ) : (
        <span className="btn-marfil" aria-hidden="true">
          {aviso.boton}
        </span>
      )}
    </Link>
  );
};
