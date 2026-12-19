import Link from "next/link";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import type { Mejor } from "@/lib/inicio/mejor";
import { focusRing } from "@/lib/ui";

const Trofeo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" />
  </svg>
);

const Mas = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" className={className} aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const Ordenar = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M8 5v14M5 8l3-3 3 3M16 19V5M13 16l3 3 3-3" />
  </svg>
);

const eyebrow = "flex items-center gap-1.5 text-[11px] font-semibold uppercase leading-4 tracking-[0.16em] text-cine";
const buttonBase = "press-scale inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-paper";

/**
 * «Lo mejor de {año}» on Inicio (FIL-I85-4): the one list the home shows. The person's number one
 * under its own light with a big outlined 1, places 2 to 9 in a strip and «+N» for the rest, and
 * the two ways in to change it. Without a top yet, the invitation to start it.
 */
export const MejorDelAno = ({ mejor }: { mejor: Mejor }) => {
  if (mejor.kind === "invita") {
    return (
      <section aria-labelledby="inicio-mejor" data-inicio="mejor" data-mejor="invita" className="mejor-card inicio-enter">
        <span className="mejor-card-velo" aria-hidden="true" />
        <div className="relative flex items-end gap-3 px-4 pt-[18px]">
          <span className="mejor-uno is-hueco" aria-hidden="true">
            1
          </span>
          <span className="mejor-hueco h-[150px] w-[100px] rounded-[10px]" aria-hidden="true" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 pb-1 pl-1">
            <p className={eyebrow}>
              <Trofeo className="size-3.5" />
              Tu top del año
            </p>
            <h2 id="inicio-mejor" className="font-serif text-[1.75rem] font-semibold leading-[1.02] tracking-[-0.02em] text-balance text-paper">
              {mejor.title}
            </h2>
          </div>
        </div>
        <p className="relative px-4 pt-4 text-sm leading-5 text-[#dfe3e7] text-pretty">{mejor.line}</p>
        <div className="relative px-4 pb-4 pt-3.5">
          <Link href={mejor.href} className={cn(buttonBase, "btn-cristal w-full", focusRing)}>
            <Mas className="size-4" />
            {mejor.boton}
          </Link>
        </div>
      </section>
    );
  }
  return (
    <section aria-labelledby="inicio-mejor" data-inicio="mejor" data-mejor="top" className="mejor-card inicio-enter">
      {mejor.first.posterPath ? (
        <span className="mejor-card-luz" aria-hidden="true">
          <PosterImage name="" posterPath={mejor.first.posterPath} sizes="390px" tmdbSize="w185" ratio="fill" />
        </span>
      ) : null}
      <span className="mejor-card-velo" aria-hidden="true" />
      <Link href={mejor.listHref} aria-label={`${mejor.title}: ${mejor.line}. Tu número 1: ${mejor.first.name}`} className={cn("relative block rounded-t-[26px] px-4 pt-[18px]", focusRing)}>
        <span className="flex items-end gap-1.5">
          <span className="mejor-uno" aria-hidden="true">
            1
          </span>
          <span className="mejor-poster relative z-[1] block h-[150px] w-[100px] shrink-0 overflow-hidden rounded-[10px]">
            <PosterImage name="" posterPath={mejor.first.posterPath} sizes="100px" tmdbSize="w342" ratio="fill" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1.5 pb-1 pl-3">
            <span className={eyebrow}>
              <Trofeo className="size-3.5" />
              Tu top del año
            </span>
            <span id="inicio-mejor" role="heading" aria-level={2} className="font-serif text-[1.75rem] font-semibold leading-[1.02] tracking-[-0.02em] text-balance text-paper">
              {mejor.title}
            </span>
            <span className="text-[0.8125rem] leading-4 text-[#dfe3e7] tabular-nums">{mejor.line}</span>
          </span>
        </span>
        <span className="mt-5 flex items-start gap-1 pb-[22px]" aria-hidden="true">
          {mejor.lugares.map((lugar) => (
            <span key={lugar.rank} className="relative min-w-0 flex-1 max-w-[31px]">
              <span className="block aspect-[2/3] overflow-hidden rounded-[5px] shadow-[0_6px_12px_-6px_#000]">
                <PosterImage name="" posterPath={lugar.film.posterPath} sizes="31px" tmdbSize="w185" ratio="fill" />
              </span>
              <span className="absolute inset-x-0 -bottom-[17px] text-center font-serif text-[11.5px] font-semibold leading-4 tabular-nums text-[#c9ced4]">{lugar.rank}</span>
            </span>
          ))}
          {mejor.mas > 0 ? (
            <span className="mejor-hueco flex aspect-[2/3] min-w-0 flex-1 max-w-[31px] items-center justify-center rounded-[5px] font-serif text-[11px] font-semibold tabular-nums text-cine">+{mejor.mas}</span>
          ) : null}
        </span>
      </Link>
      {mejor.invitacion ? <p className="relative px-4 pt-1 text-[0.8125rem] leading-4 text-[#dfe3e7]">{mejor.invitacion}</p> : null}
      <div className="relative flex gap-2.5 px-4 pb-4 pt-3.5">
        <Link href={mejor.addHref} className={cn(buttonBase, "btn-cristal flex-1", focusRing)}>
          <Mas className="size-4" />
          Agregar película
        </Link>
        <Link href={mejor.orderHref} className={cn(buttonBase, "btn-vidrio", focusRing)}>
          <Ordenar className="size-4" />
          Ordenar
        </Link>
      </div>
    </section>
  );
};
