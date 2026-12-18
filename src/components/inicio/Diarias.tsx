import type { CSSProperties } from "react";
import Link from "next/link";
import { Dibujo } from "@/components/inicio/HoyBoletos";
import { cn } from "@/lib/cn";
import type { Diarias } from "@/lib/inicio/hoy";
import { focusRing } from "@/lib/ui";

const TONO = {
  half: "bg-accent/[0.16] text-accent",
  ok: "bg-success/[0.14] text-success",
  new: "bg-white/[0.08] text-[#dfe3e7]",
} as const;

/**
 * «Las diarias de hoy» (FIL-I85-6): the dailies already launched, each with its drawing and its
 * real state, the one left half played first and lit, and a ring with how many are done.
 */
export const DiariasHoy = ({ diarias }: { diarias: Diarias | null }) => {
  if (!diarias) return null;
  return (
    <section aria-labelledby="inicio-diarias" data-inicio="diarias" className="mt-9">
      <div className="inicio-enter flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="inicio-diarias" className="font-serif text-[1.4375rem] font-semibold leading-tight tracking-[-0.01em] text-paper">
            Las diarias de hoy
          </h2>
          <p className="text-[0.8125rem] leading-5 text-fog tabular-nums text-pretty">{diarias.line}</p>
        </div>
        <span className="inicio-ring" role="img" aria-label={`${diarias.done} de ${diarias.total} diarias jugadas`} style={{ "--pct": `${Math.round((diarias.done / diarias.total) * 100)}%` } as CSSProperties}>
          <span className="inicio-ring-centro">
            {diarias.done}/{diarias.total}
          </span>
        </span>
      </div>
      <div className={cn("-mx-4 mt-3.5 flex snap-x scroll-px-4 items-stretch gap-2.5 overflow-x-auto px-4 pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", diarias.fichas.length > 3 && "inicio-hoy-rail")}>
        {diarias.fichas.map((ficha, index) => (
          <Link
            key={ficha.id}
            href={ficha.href}
            aria-label={ficha.label}
            data-diaria={ficha.id}
            data-tono={ficha.tono}
            className={cn("inicio-diaria inicio-enter press-scale", ficha.tono === "half" && "is-half", focusRing)}
            style={{ "--i": index } as CSSProperties}
          >
            <span className="inicio-diaria-art" aria-hidden="true">
              <Dibujo id={ficha.id} className="size-9" />
            </span>
            <span className="flex min-h-[74px] flex-1 flex-col gap-1.5 px-2.5 pb-2.5 pt-2">
              <span className="font-serif text-[0.9375rem] font-semibold leading-[1.12] text-balance text-paper">{ficha.name}</span>
              <span className={cn("mt-auto inline-flex items-center gap-1 self-start rounded-full px-2 py-[3px] text-[11px] font-semibold leading-[14px] tabular-nums", TONO[ficha.tono])}>{ficha.estado}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
};

/** The end of Inicio: nothing more today. */
export const FinDeInicio = () => (
  <div className="inicio-enter mt-10 flex flex-col items-center gap-1.5 pb-2 text-center" data-inicio="fin">
    <span className="h-px w-9 bg-white/20" aria-hidden="true" />
    <p className="font-serif text-[1.1875rem] font-semibold text-paper">Eso es todo por hoy</p>
    <p className="text-[0.8125rem] text-fog">Las diarias cambian a medianoche; el ranking, cada mañana.</p>
  </div>
);
