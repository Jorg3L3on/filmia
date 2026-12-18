import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { BackDisc } from "@/components/PageHeader";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { YEAR_TOP_SIZE } from "@/lib/cine-top";
import { mejorCount, mejorEditHref, mejorLibre, mejorTitle, podioOrder } from "@/lib/inicio/mejor";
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

export type YearTopItem = { id: string; name: string; posterPath: string | null; rating: number | null; watchedAt: Date | null };

const day = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "America/Mexico_City" });
const seenOn = (watchedAt: Date | null) => (watchedAt ? `Vista el ${day.format(watchedAt).replace(".", "")}` : "Vista");

const Estrella = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" />
  </svg>
);

/** One step of the podium: the poster, its number on a disc, the title on two lines and your rating. */
const Escalon = ({ rank, item }: { rank: number; item: YearTopItem | null }) => {
  const first = rank === 1;
  const box = cn("podio-escalon inicio-enter", first && "is-first");
  const style = { "--i": rank } as CSSProperties;
  const disc = <span className={cn("podio-numero", first && "is-first")}>{rank}</span>;
  if (!item) {
    return (
      <div className={box} style={style} data-podio={rank} aria-hidden="true">
        <span className="relative block w-full">
          <span className="mejor-hueco block aspect-[2/3] w-full rounded-[10px]" />
          {disc}
        </span>
        <span className="mt-3 text-xs font-semibold text-fog">Libre</span>
      </div>
    );
  }
  return (
    <Link href={`/titulos/${item.id}`} className={cn(box, "press-scale", focusRing)} style={style} data-podio={rank} aria-label={`Número ${rank}: ${item.name}${item.rating != null ? `. Tu nota: ${item.rating}` : ""}`}>
      <span className="relative block w-full">
        <span className={cn("podio-poster block aspect-[2/3] w-full overflow-hidden rounded-[10px]", first && "is-first")}>
          <PosterImage name="" posterPath={item.posterPath} sizes={first ? "118px" : "98px"} tmdbSize="w342" ratio="fill" />
        </span>
        {disc}
      </span>
      <span className="mt-3 flex max-w-full min-w-0 flex-col items-center gap-0.5">
        <span className={cn("line-clamp-2 font-serif font-semibold leading-[1.15] text-balance text-paper [overflow-wrap:anywhere]", first ? "text-[0.9375rem]" : "text-[0.84rem]")}>{item.name}</span>
        {item.rating != null ? (
          <span className="flex items-center gap-[3px] text-xs font-bold text-star tabular-nums">
            <Estrella className="size-[11px]" />
            {item.rating}
          </span>
        ) : null}
      </span>
    </Link>
  );
};

/**
 * The person's top of the year, open (FIL-I85-4): its light and count on top, the podium read
 * 2, 1, 3, places 4 on as rows with the day it was seen and the rating, and the first free place.
 * `actions` are the header's own (share); `canEdit` shows the two ways in to change the top.
 */
export const YearTopLista = ({ year, items, canEdit, actions, backHref = "/listas", backLabel = "Todas las listas" }: { year: number; items: YearTopItem[]; canEdit: boolean; actions?: ReactNode; backHref?: string; backLabel?: string }) => {
  const top = items.slice(0, YEAR_TOP_SIZE);
  const libre = mejorLibre(top.length);
  const [count, of] = mejorCount(top.length).split(" de ");
  const editHref = mejorEditHref(year);
  const button = "press-scale inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-[18px] text-[0.9375rem] font-semibold text-paper";
  return (
    <div className="year-top mx-auto w-full max-w-lg" data-lista="year-top">
      {top[0]?.posterPath ? (
        <span className="year-top-luz" aria-hidden="true">
          <PosterImage name="" posterPath={top[0].posterPath} sizes="390px" tmdbSize="w185" ratio="fill" />
        </span>
      ) : null}
      <span className="year-top-velo" aria-hidden="true" />
      <div className="relative flex items-center justify-between gap-3">
        <BackDisc href={backHref} label={backLabel} />
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>
      <header className="inicio-enter relative mt-4 flex flex-col gap-1">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase leading-4 tracking-[0.16em] text-cine">
          <Trofeo className="size-3.5" />
          Tu top del año
        </p>
        <div className="flex items-end justify-between gap-3">
          <h1 className="font-serif text-[2.125rem] font-semibold leading-none tracking-[-0.025em] text-balance text-paper">{mejorTitle(year)}</h1>
          <p className="shrink-0 pb-[3px] font-serif text-[0.9375rem] font-semibold text-[#dfe3e7] tabular-nums" aria-label={`${count} de ${of} lugares`}>
            <span className="text-2xl text-paper">{count}</span> de {of}
          </p>
        </div>
      </header>

      <ol className="podio" aria-label="Podio" data-lista="podio">
        <span className="podio-luz" aria-hidden="true" />
        {podioOrder(top).map(({ rank, item }) => (
          <li key={rank} className="contents">
            <Escalon rank={rank} item={item} />
          </li>
        ))}
      </ol>

      {canEdit ? (
        <div className="inicio-enter relative mt-[18px] flex gap-2.5">
          <Link href={editHref} className={cn(button, "btn-cristal flex-1", focusRing)}>
            <Mas className="size-[18px]" />
            Agregar película
          </Link>
          <Link href={editHref} className={cn(button, "btn-vidrio", focusRing)}>
            <Ordenar className="size-[18px]" />
            Ordenar
          </Link>
        </div>
      ) : null}

      {top.length > 3 || libre ? (
        <ol start={4} className="relative mt-3.5 flex flex-col" data-lista="filas">
          {top.slice(3).map((item, index) => (
            <li key={item.id} className="border-t border-white/[0.07]">
              <Link href={`/titulos/${item.id}`} className={cn("flex min-h-[66px] items-center gap-3 rounded-lg py-1.5", focusRing)}>
                <span className="w-[26px] shrink-0 text-center font-serif text-[1.625rem] font-semibold leading-none text-[#aab1b9] tabular-nums">{index + 4}</span>
                <span className="block h-[54px] w-9 shrink-0 overflow-hidden rounded-md">
                  <PosterImage name="" posterPath={item.posterPath} sizes="36px" tmdbSize="w185" ratio="fill" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="line-clamp-2 font-serif text-base font-semibold leading-[1.18] text-paper [overflow-wrap:anywhere]">{item.name}</span>
                  <span className="mt-px truncate text-xs text-fog tabular-nums">{seenOn(item.watchedAt)}</span>
                </span>
                {item.rating != null ? (
                  <span className="flex h-7 shrink-0 items-center gap-1 rounded-full bg-star/[0.12] px-[9px] text-[0.8125rem] font-bold text-star tabular-nums" aria-label={`Tu nota: ${item.rating}`}>
                    <Estrella className="size-[13px]" />
                    {item.rating}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
          {libre ? (
            <li className="border-t border-white/[0.07]" data-lista="libre">
              <span className="flex min-h-[66px] items-center gap-3 py-1.5">
                <span className="w-[26px] shrink-0 text-center font-serif text-[1.625rem] font-semibold leading-none text-cine tabular-nums">{libre.rank}</span>
                <span className="mejor-hueco grid h-[54px] w-9 shrink-0 place-items-center rounded-md text-cine">
                  <Mas className="size-4" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[0.9375rem] font-semibold text-paper">{libre.title}</span>
                  <span className="text-xs text-fog">{libre.line}</span>
                </span>
              </span>
            </li>
          ) : null}
        </ol>
      ) : null}
    </div>
  );
};
