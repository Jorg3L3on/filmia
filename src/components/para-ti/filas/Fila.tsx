"use client";

import Link from "next/link";
import { memo, useId, useRef, type ReactNode } from "react";
import { PersonFaceCircle } from "@/components/ficha/PersonFace";
import { Anillo, Flecha, Portada, Puntos, type AlSostener } from "@/components/para-ti/filas/piezas";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { filaHref, personaHref } from "@/lib/filas/rutas";
import type { Cara, FilaTitulo, FilaVista } from "@/lib/filas/types";
import { focusRing } from "@/lib/ui";

/** One row of Para ti: its header (what it is, never why in a paragraph) and its covers. */

/** A rail that runs to both edges of the screen; with a mouse, two arrows move it. */
export const Riel = ({ children, className, label }: { children: ReactNode; className?: string; label?: string }) => {
  const ref = useRef<HTMLUListElement>(null);
  const slide = (direction: 1 | -1) => {
    const rail = ref.current;
    rail?.scrollBy({ left: direction * rail.clientWidth * 0.8, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <div className="fl-riel-caja">
      <ul ref={ref} className={cn("fl-riel", className)} aria-label={label}>
        {children}
      </ul>
      {([-1, 1] as const).map((direction) => (
        <button key={direction} type="button" tabIndex={-1} aria-hidden="true" className={cn("cine-disco fl-mover", direction === -1 ? "is-antes" : "is-despues")} onClick={() => slide(direction)}>
          <span className={direction === -1 ? "rotate-180" : undefined}>
            <Flecha />
          </span>
        </button>
      ))}
    </div>
  );
};

export const CaraRedonda = ({ cara }: { cara: Cara }) => (
  <Link href={personaHref(cara)} prefetch={false} className={cn("fl-cara press-scale", focusRing)}>
    <PersonFaceCircle name={cara.name} profilePath={cara.profilePath} className="fl-cara-foto" sizes="(min-width: 64rem) 132px, 92px" initialsClassName="text-2xl" />
    <span>{cara.short}</span>
  </Link>
);

const Izquierda = ({ fila, seen }: { fila: FilaVista; seen: number }) => {
  if (fila.familia === "ruta") return <Anillo seen={seen} total={fila.titles.length} />;
  if (fila.cara) return <PersonFaceCircle name={fila.cara.name} profilePath={fila.cara.profilePath} className="size-12" sizes="48px" initialsClassName="text-sm" />;
  if (fila.semilla)
    return (
      <span className="fl-semilla">
        <PosterImage name="" posterPath={fila.semilla.posterPath} ratio="fill" sizes="30px" tmdbSize="w185" />
      </span>
    );
  return null;
};

type Props = {
  fila: FilaVista;
  /** Its covers as they are now. */
  titles: FilaTitulo[];
  grande?: boolean;
  priority?: boolean;
  onHold: AlSostener;
  onMenu: (fila: FilaVista) => void;
};

export const Fila = memo(function Fila({ fila, titles, grande = false, priority = false, onHold, onMenu }: Props) {
  const id = useId();
  const numbered = fila.familia === "grandes";
  const seen = titles.filter((title) => title.seen).length;
  const sizes = grande ? "(min-width: 64rem) 232px, 158px" : "(min-width: 64rem) 168px, 112px";
  return (
    <section className={cn("fl-fila", grande && "is-grande")} aria-labelledby={id} data-nav-anchor={`fila:${fila.key}`} data-fila={fila.key} data-familia={fila.familia}>
      <div className="fl-cabeza">
        <Link href={filaHref(fila)} prefetch={false} className={cn("fl-cabeza-ir", focusRing)}>
          <Izquierda fila={fila} seen={seen} />
          <span className="min-w-0">
            {fila.why ? <span className="fl-porque">{fila.why}</span> : null}
            <h2 id={id} className="fl-titulo">
              {fila.title}
              <Flecha />
            </h2>
          </span>
        </Link>
        <button type="button" className={cn("fl-puntos press-scale", focusRing)} aria-label={`Opciones de ${fila.title}`} aria-haspopup="dialog" onClick={() => onMenu(fila)} data-para-ti="opciones">
          <Puntos />
        </button>
      </div>
      {fila.gente ? (
        <Riel className="is-gente">
          {fila.gente.map((cara) => (
            <li key={cara.id}>
              <CaraRedonda cara={cara} />
            </li>
          ))}
        </Riel>
      ) : (
        <Riel className={cn(numbered && "is-numerada")}>
          {titles.map((title, index) => (
            <li key={title.key}>
              {numbered ? (
                <span className="fl-numero" aria-hidden="true">
                  {index + 1}
                </span>
              ) : null}
              <Portada title={title} sizes={sizes} priority={priority && index < 3} onHold={onHold} />
            </li>
          ))}
        </Riel>
      )}
    </section>
  );
});
