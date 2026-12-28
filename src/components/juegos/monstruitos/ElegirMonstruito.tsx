"use client";

import { useEffect, useRef, useState } from "react";
import { CRITTER_COUNT, Elenco, Monstruito } from "@/components/juegos/monstruitos/Monstruito";
import { Ic } from "@/components/juegos/piezas/Ic";
import { suena } from "@/lib/juegos/sonidos";
import { useBackToClose } from "@/lib/use-back-to-close";

const PAGE = 15;

/** Keeps the keyboard inside an open sheet and closes it with Escape or Back. */
export const useHoja = (onClose: () => void) => {
  const panel = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      // A sheet over another one: only the last one listens.
      if ([...document.querySelectorAll("[data-hoja]")].at(-1) !== panel.current) return;
      if (event.key === "Escape") close.current();
      if (event.key !== "Tab" || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>("button:not([disabled]), input, a[href]")];
      const edge = event.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement !== edge) return;
      event.preventDefault();
      (event.shiftKey ? items.at(-1) : items[0])?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, []);
  useBackToClose(true, onClose);
  return panel;
};

/** «Elige tu monstruito»: nobody is stuck with the one they were given. */
export const ElegirMonstruito = ({
  name,
  seat,
  value,
  taken,
  onPick,
  onClose,
}: {
  name: string;
  seat: number;
  value: number;
  /** Who has each monstruito already. */
  taken: ReadonlyMap<number, string>;
  onPick: (critter: number) => void;
  onClose: () => void;
}) => {
  const [page, setPage] = useState(() => Math.floor(value / PAGE));
  const panel = useHoja(onClose);
  const pages = Math.ceil(CRITTER_COUNT / PAGE);
  return (
    <div className="jg-hoja-capa" data-grupo="elegir">
      <button type="button" className="jg-hoja-cierra" aria-label="Cerrar" tabIndex={-1} onClick={onClose} />
      <Elenco critters={Array.from({ length: CRITTER_COUNT }, (_, index) => index)} />
      <section ref={panel} role="dialog" aria-modal="true" aria-labelledby="jg-elegir" tabIndex={-1} className="jg-hoja jg-elegir" data-hoja="">
        <div className="jg-elegir-cabeza">
          <Monstruito key={value} critter={value} seat={seat} gesto="ok" className="jg-golpe" />
          <div>
            <h2 id="jg-elegir" className="jg-sf">
              {name}
            </h2>
            <p>Elige tu monstruito</p>
          </div>
        </div>
        <ul>
          {Array.from({ length: PAGE }, (_, index) => page * PAGE + index)
            .filter((critter) => critter < CRITTER_COUNT)
            .map((critter) => {
              const on = critter === value;
              const owner = taken.get(critter);
              return (
                <li key={critter}>
                  <button
                    type="button"
                    className="jg-press"
                    aria-pressed={on}
                    aria-label={`Monstruito ${critter + 1}${owner && !on ? `, lo tiene ${owner}` : ""}`}
                    onClick={() => {
                      onPick(critter);
                      suena("toque");
                    }}
                  >
                    <Monstruito critter={critter} seat={seat} gesto={on ? "ok" : "n"} />
                    <span>{on ? name : (owner ?? "")}</span>
                  </button>
                </li>
              );
            })}
        </ul>
        <button type="button" className="jg-vidrio jg-press" onClick={() => setPage((page + 1) % pages)}>
          <Ic name="revolver" size={19} />
          Ver otros
        </button>
        <button type="button" className="jg-cristal jg-press" onClick={onClose} data-grupo="listo">
          Listo
        </button>
      </section>
    </div>
  );
};
