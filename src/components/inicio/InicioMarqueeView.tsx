import Link from "next/link";
import { InicioEyebrow } from "@/components/inicio/InicioEyebrow";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import type { InicioMarquee } from "@/lib/inicio/marquee";
import { QUE_VER_PATH } from "@/lib/nav";
import type { NightEnds } from "@/lib/tonight";
import { buttonClass, focusRing } from "@/lib/ui";
import { VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";

type Slot = "left" | "center" | "right";

/** Middle poster first; the others flank it. */
const slotsFor = (count: number): Slot[] =>
  count >= 3 ? ["center", "left", "right"] : count === 2 ? ["center", "right"] : ["center"];

const slotClass: Record<Slot, string> = {
  center: "inicio-poster-center z-10 w-[44%]",
  left: "inicio-poster-left z-0 w-[34%]",
  right: "inicio-poster-right z-0 w-[34%]",
};

/** Qué ver on Inicio: three real posters, the middle one's light behind them, two buttons. */
export const InicioMarqueeView = ({ marquee, nightEnds }: { marquee: InicioMarquee; nightEnds: NightEnds }) => {
  const slots = slotsFor(marquee.posters.length);
  const style = marquee.glow ? ({ "--que-ver-glow": marquee.glow } as React.CSSProperties) : undefined;
  return (
    <section aria-labelledby="inicio-que-ver" className="inicio-marquee mt-6 flex flex-col items-center text-center" style={style}>
      <div className="inicio-fan relative mx-auto flex h-[17.5rem] w-full max-w-sm items-end justify-center" aria-hidden="true">
        <div className="inicio-glow" />
        {marquee.posters.map((poster, index) => (
          <div
            key={poster.id}
            className={cn("inicio-poster absolute bottom-0 overflow-hidden rounded-2xl shadow-panel", slotClass[slots[index]])}
            style={{ "--inicio-i": index } as React.CSSProperties}
          >
            <PosterImage name={poster.name} posterPath={poster.posterPath} tmdbSize="w342" sizes="(max-width: 640px) 44vw, 180px" priority={index === 0} />
          </div>
        ))}
      </div>
      <div className="mt-5"><InicioEyebrow nightEnds={nightEnds} /></div>
      <h2 id="inicio-que-ver" className="mt-1 text-4xl font-semibold tracking-tight">
        Qué ver
      </h2>
      <p className="mt-2 w-full max-w-sm truncate px-4 text-sm text-fog">{marquee.line}</p>
      <div className="mt-5 flex w-full max-w-sm items-center justify-center gap-3 px-4">
        <Link href={QUE_VER_PATH} className={buttonClass({ variant: "glass-lit", size: "lg", className: "flex-1 whitespace-nowrap px-4" })}>
          Abrir el mazo
        </Link>
        <Link href={VER_JUNTOS_PATH} className={buttonClass({ variant: "glass", size: "lg", className: "flex-1 whitespace-nowrap px-4" })}>
          Ver juntos
        </Link>
      </div>
    </section>
  );
};

/** Nothing to open: the deck is empty, or no platform is chosen yet. */
export const InicioEmpty = ({ title, description, href, label }: { title: string; description: string; href: string; label: string }) => (
  <section aria-labelledby="inicio-vacio" className="mt-16 flex flex-col items-center text-center">
    <h2 id="inicio-vacio" className="text-2xl font-semibold">
      {title}
    </h2>
    <p className="mt-2 max-w-xs text-sm text-fog">{description}</p>
    <Link href={href} className={cn(buttonClass({ variant: "glass-lit", size: "lg", className: "mt-5" }), focusRing)}>
      {label}
    </Link>
  </section>
);
