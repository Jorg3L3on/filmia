import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ExtrasButton } from "@/components/juegos/ExtrasButton";
import { MarquesinaEyebrow } from "@/components/inicio/MarquesinaEyebrow";
import { MarquesinaLinea, MarquesinaRail, MarquesinaVivo } from "@/components/inicio/MarquesinaRail";
import { cn } from "@/lib/cn";
import type { Marquesina as MarquesinaData } from "@/lib/inicio/marquesina";
import type { NightEnds } from "@/lib/tonight";
import { focusRing } from "@/lib/ui";

/** The deck's place when tonight has no film yet: three dashed cards, the middle one asks for a title. */
const GhostDeck = () => (
  <div className="inicio-deck" aria-hidden="true">
    <div className="inicio-deck-card is-left is-ghost" />
    <div className="inicio-deck-card is-right is-ghost" />
    <div className="inicio-deck-card is-center is-ghost is-ask">
      <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round">
        <path d="M12 5v14M5 12h14" />
      </svg>
    </div>
  </div>
);

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="5.5" />
    <path d="m15.5 15.5 4 4" />
  </svg>
);

const primaryClass = cn("btn-cristal press-scale inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full px-6 text-base font-semibold", focusRing);

const Frame = ({ ambient, juegosFresh, deck, children }: { ambient: string | null; juegosFresh: boolean; deck: ReactNode; children: ReactNode }) => (
  <section className="inicio-marquesina" data-inicio="marquesina" style={ambient ? ({ "--inicio-glow": ambient } as CSSProperties) : undefined} aria-labelledby="inicio-que-ver">
    <div className="inicio-light" aria-hidden="true" />
    {/* `avatar-room`: the row ends before Perfil's floating avatar on a phone (FIL-I60-1). */}
    <div className="avatar-room relative flex items-center">
      <ExtrasButton fresh={juegosFresh} className="inicio-enter" />
    </div>
    {deck}
    <div className="inicio-text inicio-enter relative flex flex-col gap-0.5">{children}</div>
  </section>
);

/**
 * Inicio's top (FIL-I85-1): Extras and, under it, «Qué ver» with tonight's deck in small. Since
 * FIL-I86-1 the small deck swipes round and the card in the middle lights the page and names
 * itself in the line. A tap on the middle card opens its ficha (FIL-I88-1).
 */
export const Marquesina = ({ data, nightEnds, juegosFresh }: { data: MarquesinaData; nightEnds: NightEnds; juegosFresh: boolean }) => (
  <MarquesinaVivo cards={data.cards} count={data.count}>
    <Frame ambient={data.ambient} juegosFresh={juegosFresh} deck={<MarquesinaRail />}>
      <MarquesinaEyebrow nightEnds={nightEnds} />
      <h1 id="inicio-que-ver" className="font-serif text-[3.125rem] font-semibold leading-[0.98] tracking-[-0.03em] text-paper">
        Qué ver
      </h1>
      <MarquesinaLinea fallback={data.line} />
    </Frame>
  </MarquesinaVivo>
);

/** The same top when tonight has no film: it says why and offers the one thing that fixes it. */
export const MarquesinaVacia = ({
  juegosFresh,
  eyebrow,
  line,
  actionHref,
  actionLabel,
}: {
  juegosFresh: boolean;
  eyebrow: string;
  line: string;
  actionHref: string;
  actionLabel: string;
}) => (
  <Frame ambient={null} juegosFresh={juegosFresh} deck={<GhostDeck />}>
    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-tint)]">{eyebrow}</p>
    <h1 id="inicio-que-ver" className="font-serif text-[3.125rem] font-semibold leading-[0.98] tracking-[-0.03em] text-paper">
      Qué ver
    </h1>
    <p className="mt-1 text-sm text-paper/90" data-inicio="linea">
      {line}
    </p>
    <div className="mt-3.5 flex">
      <Link href={actionHref} className={primaryClass} data-inicio="vacio-accion">
        <SearchIcon />
        {actionLabel}
      </Link>
    </div>
  </Frame>
);
