import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { PosterImage } from "@/components/PosterImage";
import { ExtrasButton } from "@/components/juegos/ExtrasButton";
import { MarquesinaEyebrow } from "@/components/inicio/MarquesinaEyebrow";
import { cn } from "@/lib/cn";
import type { Marquesina as MarquesinaData, MarquesinaCard } from "@/lib/inicio/marquesina";
import type { NightEnds } from "@/lib/tonight";
import { QUE_VER_PATH } from "@/lib/nav";
import { focusRing } from "@/lib/ui";
import { VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";

/** Where each poster of the small deck sits: the opener in the middle, the next ones fanned out. */
const SLOTS = ["is-center", "is-left", "is-right", "is-far-left", "is-far-right"] as const;

const Deck = ({ cards }: { cards: MarquesinaCard[] }) => (
  <div className="inicio-deck" aria-hidden="true">
    {cards.map((card, index) => (
      <div key={card.id} className={cn("inicio-deck-card", SLOTS[index])}>
        <PosterImage name={card.name} posterPath={card.posterPath} ratio="fill" sizes="144px" priority={index === 0} tmdbSize="w342" />
      </div>
    ))}
  </div>
);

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

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" aria-hidden="true">
    <path d="M8 5.5v13l11-6.5z" />
  </svg>
);

const PeopleIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9" cy="9" r="3.2" />
    <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
    <circle cx="17" cy="10" r="2.4" />
    <path d="M16 14.6a4.5 4.5 0 0 1 4.5 4.4" />
  </svg>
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
 * Inicio's top (FIL-I85-1): Extras and, under it, «Qué ver» with tonight's deck in small. The
 * opener's poster lights the page. «Abrir el mazo» opens the deck in its own page, unchanged.
 */
export const Marquesina = ({ data, nightEnds, juegosFresh }: { data: MarquesinaData; nightEnds: NightEnds; juegosFresh: boolean }) => (
  <Frame ambient={data.ambient} juegosFresh={juegosFresh} deck={<Deck cards={data.cards} />}>
    <MarquesinaEyebrow nightEnds={nightEnds} />
    <h1 id="inicio-que-ver" className="font-serif text-[3.125rem] font-semibold leading-[0.98] tracking-[-0.03em] text-paper">
      Qué ver
    </h1>
    <p className="mt-1 text-pretty text-sm text-paper/90" data-inicio="linea">
      {data.line}
    </p>
    <div className="mt-3.5 flex gap-2.5">
      <Link href={QUE_VER_PATH} className={primaryClass} data-inicio="abrir-mazo">
        <PlayIcon />
        Abrir el mazo
      </Link>
      <Link
        href={VER_JUNTOS_PATH}
        className={cn("btn-vidrio press-scale inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-base font-semibold text-paper", focusRing)}
        data-ver-juntos-entry="inicio"
      >
        <PeopleIcon />
        Ver juntos
      </Link>
    </div>
  </Frame>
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
