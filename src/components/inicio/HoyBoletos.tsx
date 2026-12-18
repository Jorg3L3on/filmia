import type { CSSProperties } from "react";
import Link from "next/link";
import { HoyReintentar } from "@/components/inicio/HoyReintentar";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import type { Boleto } from "@/lib/inicio/hoy";
import { focusRing } from "@/lib/ui";

/** Left, top, width (px) and tilt of each card of the hand, by how many there are. The middle one is on top. */
const HAND: Record<number, [number, number, number, number][]> = {
  1: [[66, 30, 54, 0]],
  2: [[42, 34, 50, -7], [94, 34, 50, 7]],
  3: [[30, 38, 46, -9], [66, 30, 54, 0], [110, 38, 46, 9]],
  4: [[14, 44, 42, -13], [46, 34, 48, -5], [92, 34, 48, 5], [130, 44, 42, 13]],
  5: [[8, 46, 42, -15], [32, 38, 46, -8], [66, 30, 54, 0], [108, 38, 46, 8], [136, 46, 42, 15]],
};

/** The game's own drawing, large, for a ticket with no poster to show. */
export const Dibujo = ({ id, className = "size-12" }: { id: string; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={cn("relative text-[var(--accent-tint)] drop-shadow-[0_6px_14px_rgb(0_0_0/0.5)]", className)} aria-hidden="true">
    {id === "mayor" ? (
      <path d="M7 10l5-5 5 5M7 14l5 5 5-5" />
    ) : id === "linea" ? (
      <path d="M3 12h18M7 8v8M12 6v12M17 9v6" />
    ) : id === "reparto" ? (
      <path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19a5.5 5.5 0 0 1 11 0M16 5.2a3 3 0 0 1 0 5.6M17.5 14a5.5 5.5 0 0 1 3 5" />
    ) : id === "cuadricula" ? (
      <path d="M4 4h16v16H4zM9.33 4v16M14.67 4v16M4 9.33h16M4 14.67h16" />
    ) : id === "cine" ? (
      <path d="M4 8.5a2 2 0 0 0 0 4v3h16v-3a2 2 0 0 0 0-4v-3H4zM14 6v10" />
    ) : id === "tanda" ? (
      <path d="M7 5h10a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM10 10h4M10 14h4" />
    ) : (
      <path d="M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 3v3M12 18v3M3 12h3M18 12h3" />
    )}
  </svg>
);

/** The ticket's image: the premiere's poster full bleed, a hand of real posters over their own light, or the game's drawing. */
const Imagen = ({ boleto }: { boleto: Boleto }) => {
  if (boleto.posters.length === 0) {
    return (
      <span className="inicio-boleto-art is-dibujo" aria-hidden="true">
        <Dibujo id={boleto.glyph} />
      </span>
    );
  }
  if (boleto.id === "estreno") {
    return (
      <span className="inicio-boleto-art" aria-hidden="true">
        <PosterImage name="" posterPath={boleto.posters[0]!} sizes="190px" tmdbSize="w342" ratio="fill" className="object-[50%_18%]" />
      </span>
    );
  }
  const hand = HAND[boleto.posters.length] ?? HAND[5]!;
  const middle = (hand.length - 1) / 2;
  return (
    <span className="inicio-boleto-art" aria-hidden="true">
      <span className="inicio-boleto-luz">
        <PosterImage name="" posterPath={boleto.posters[Math.floor(middle)]!} sizes="190px" tmdbSize="w185" ratio="fill" />
      </span>
      <span className="inicio-boleto-mano absolute left-1/2 top-0 -ml-[93px] block h-[120px] w-[186px]">
        {boleto.posters.slice(0, hand.length).map((posterPath, index) => {
          const [left, top, width, tilt] = hand[index]!;
          return (
            <span
              key={`${posterPath}-${index}`}
              className="inicio-boleto-carta"
              style={{ left, top, width, height: width * 1.5, zIndex: 3 - Math.round(Math.abs(index - middle)), "--tilt": `${tilt}deg`, "--i": index } as CSSProperties}
            >
              <PosterImage name="" posterPath={posterPath} sizes="54px" tmdbSize="w185" ratio="fill" />
            </span>
          );
        })}
      </span>
    </span>
  );
};

const Flecha = ({ activo }: { activo: boolean }) => (
  <span className={cn("grid size-[34px] shrink-0 place-items-center rounded-full", activo ? "btn-cristal" : "border border-white/[0.12] bg-white/[0.07] text-fog")} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="size-[17px]">
      <path d="M9 6l6 6-6 6" />
    </svg>
  </span>
);

/** One ticket: image with its category and state, the perforation with two notches, and the stub with name, line and arrow. */
const BoletoCard = ({ boleto, index }: { boleto: Boleto; index: number }) => (
  <Link
    href={boleto.href}
    aria-label={`${boleto.name}. ${boleto.linea}. ${boleto.estado}. ${boleto.accion}`}
    data-boleto={boleto.id}
    data-tono={boleto.tono}
    className={cn("inicio-boleto-link inicio-enter press-scale", focusRing)}
    style={{ "--i": index } as CSSProperties}
  >
    <span className="inicio-boleto">
      <Imagen boleto={boleto} />
      <span className="inicio-boleto-velo" aria-hidden="true" />
      <span className="inicio-boleto-cat">{boleto.categoria}</span>
      <span className="inicio-boleto-estado">{boleto.estado}</span>
      <span className="inicio-boleto-perf" aria-hidden="true" />
      <span className="absolute inset-x-0 bottom-0 flex h-[72px] items-center gap-2 pl-3 pr-2.5">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 font-serif text-[1.0625rem] font-semibold leading-[1.15] text-paper [overflow-wrap:anywhere]">{boleto.name}</span>
          <span className="mt-0.5 truncate text-xs leading-4 text-[#aab1b9] tabular-nums">{boleto.linea}</span>
        </span>
        <Flecha activo={boleto.activo} />
      </span>
    </span>
  </Link>
);

/** «Hoy» (FIL-I85-2): the day's tickets in a row that fades out on the right when it goes on. */
export const HoyBoletos = ({ boletos }: { boletos: Boleto[] | null }) =>
  boletos?.length === 0 ? null : (
  <section aria-labelledby="inicio-hoy" className="mt-6">
    <h2 id="inicio-hoy" className="mb-3 text-xl font-semibold tracking-tight">
      Hoy
    </h2>
    {boletos === null ? (
      <HoyReintentar />
    ) : (
      <div
        className={cn(
          "-mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-3 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          boletos.length > 2 && "inicio-hoy-rail",
        )}
        data-inicio="boletos"
      >
        {boletos.map((boleto, index) => (
          <BoletoCard key={boleto.id} boleto={boleto} index={index} />
        ))}
      </div>
    )}
  </section>
);
