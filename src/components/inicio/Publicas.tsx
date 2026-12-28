import type { CSSProperties } from "react";
import Link from "next/link";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import type { Portada, Publicas } from "@/lib/inicio/publicas";
import { focusRing } from "@/lib/ui";

const Poster = ({ posterPath, className, sizes }: { posterPath: string | null | undefined; className: string; sizes: string }) =>
  posterPath ? (
    <span className={cn("publica-poster", className)}>
      <PosterImage name="" posterPath={posterPath} sizes={sizes} tmdbSize="w342" ratio="fill" />
    </span>
  ) : null;

/** One list as a cover: three whole posters fanned over the light of the first, where it comes from, its name and how much of it you have seen. */
const Cover = ({ portada, index }: { portada: Portada; index: number }) => {
  const [first, second, third] = portada.posters;
  return (
    <Link href={portada.href} aria-label={portada.label} data-publica={portada.slug} className={cn("publica inicio-enter press-scale", focusRing)} style={{ "--i": index } as CSSProperties}>
      {first ? (
        <span className="publica-luz" aria-hidden="true">
          <PosterImage name="" posterPath={first} sizes="236px" tmdbSize="w185" ratio="fill" />
        </span>
      ) : null}
      <span className="publica-velo" aria-hidden="true" />
      <span aria-hidden="true">
        <Poster posterPath={second} className="is-left" sizes="71px" />
        <Poster posterPath={third} className="is-right" sizes="71px" />
        <Poster posterPath={first} className="is-center" sizes="85px" />
      </span>
      <span className="absolute inset-x-3.5 bottom-3.5 z-[3] flex flex-col gap-1.5">
        <span className="flex min-w-0 items-center gap-1.5 text-paper/90">
          <span className="grid size-[22px] shrink-0 place-items-center rounded-full bg-white/15" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="size-3">
              <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
            </svg>
          </span>
          <span className="truncate text-[min(0.875rem,4.4vw)] font-medium leading-5">{portada.origen}</span>
        </span>
        <span className="line-clamp-3 font-serif text-[min(1.375rem,6.9vw)] font-semibold leading-[1.08] tracking-[-0.01em] text-paper [overflow-wrap:anywhere]">{portada.name}</span>
        <span className="flex items-center gap-2">
          <span className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-white/[0.16]">
            <span className="block h-full rounded-full bg-white" style={{ width: `${portada.pct}%` }} />
          </span>
          <span className="shrink-0 text-sm leading-5 text-[#d5d9dd] tabular-nums">{portada.line}</span>
        </span>
      </span>
    </Link>
  );
};

/** «Listas públicas» (FIL-I85-7): Filmia's published lists as a row of covers, and the way to all of them. */
export const ListasPublicas = ({ publicas }: { publicas: Publicas | null }) => {
  if (!publicas) return null;
  return (
    <section aria-labelledby="inicio-publicas" data-inicio="publicas" className="mt-9">
      <div className="inicio-enter flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-[1_1_11rem] flex-col gap-0.5">
          <h2 id="inicio-publicas" className="font-serif text-[1.4375rem] font-semibold leading-tight tracking-[-0.01em] text-paper">
            Listas públicas
          </h2>
          <p className="text-sm leading-5 text-fog">¿No sabes qué ver? Empieza por una.</p>
        </div>
        <Link href={publicas.todasHref} className={cn("vidrio press-scale inline-flex min-h-11 shrink-0 items-center gap-1 px-4 text-sm font-semibold", focusRing)}>
          {publicas.todasLabel} <span aria-hidden="true">›</span>
        </Link>
      </div>
      <div className={cn("-mx-4 mt-3.5 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", publicas.portadas.length > 1 && "inicio-hoy-rail")} data-inicio="portadas">
        {publicas.portadas.map((portada, index) => (
          <Cover key={portada.slug} portada={portada} index={index} />
        ))}
      </div>
    </section>
  );
};
