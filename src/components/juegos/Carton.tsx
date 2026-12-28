"use client";

import Link from "next/link";
import { useOptimistic, useTransition, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { BINGO_PATH } from "@/lib/juegos/bingo/core";
import { focusRing } from "@/lib/ui";

export type CasillaDelCarton = {
  id: string;
  index: number;
  label: string;
  ticked: boolean;
  film: { name: string; posterPath: string | null; href: string | null } | null;
};

const plainClick = (event: MouseEvent) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/**
 * The nine squares of the month. A free one is chosen at the touch, before the server answers, and
 * takes the place of the page in the history: one Back leaves the bingo. A ticked one opens its film.
 */
export const Carton = ({ casillas, elegida }: { casillas: readonly CasillaDelCarton[]; elegida: number }) => {
  const router = useRouter();
  const [, empieza] = useTransition();
  const [marcada, marca] = useOptimistic(elegida);
  return (
    <ol className="ex-bingo" aria-label="Cartón del mes">
      {casillas.map((casilla) => {
        const on = casilla.index === marcada && !casilla.ticked;
        const href = `${BINGO_PATH}?casilla=${casilla.index}`;
        return (
          <li key={casilla.id}>
            <Link
              href={casilla.film?.href ?? href}
              replace={!casilla.film?.href}
              scroll={Boolean(casilla.film?.href)}
              aria-current={on ? "true" : undefined}
              aria-label={casilla.film ? `${casilla.label}: tachada con ${casilla.film.name}. Ver la película` : `${casilla.label}: sin tachar`}
              className={cn(casilla.ticked ? null : "ex-panel", on && "ex-elegida", focusRing)}
              data-bingo-square={casilla.id}
              data-ticked={casilla.ticked ? "1" : "0"}
              onClick={(event) => {
                if (casilla.film?.href || !plainClick(event)) return;
                event.preventDefault();
                empieza(() => {
                  marca(casilla.index);
                  router.replace(href, { scroll: false });
                });
              }}
            >
              {casilla.film ? (
                <>
                  <span className="absolute inset-0">
                    <PosterImage name={casilla.film.name} posterPath={casilla.film.posterPath} sizes="120px" tmdbSize="w185" ratio="fill" />
                  </span>
                  <span className="ex-bingo-velo" aria-hidden="true" />
                  <span className="relative">
                    <span className="ex-bingo-si" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" className="size-4">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    </span>
                    {casilla.label}
                  </span>
                </>
              ) : (
                <span>{casilla.label}</span>
              )}
            </Link>
          </li>
        );
      })}
    </ol>
  );
};
