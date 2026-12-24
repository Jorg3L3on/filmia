"use client";

import { useSyncExternalStore } from "react";
import {
  Monstruito,
  type Gesto,
} from "@/components/juegos/monstruitos/Monstruito";
import type { ApeResult, ApeSeat } from "@/lib/juegos/a-poco-existe/core";

/**
 * Pieces both screens of «¿A poco existe?» share (FIL-106): the clock, the names and the words for
 * a result. Nothing here knows about the room.
 */

/* One clock for every component on the page: it only runs while something is looking at it. */
let reading = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const watchers = new Set<() => void>();
const tick = () => {
  reading = Date.now();
  for (const watcher of watchers) watcher();
};
const subscribe = (watcher: () => void) => {
  watchers.add(watcher);
  if (timer === null) {
    reading = Date.now();
    timer = setInterval(tick, 200);
  }
  return () => {
    watchers.delete(watcher);
    if (watchers.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
};

/**
 * Milliseconds left until `deadline` (epoch ms), or null when the phase has no clock or the page
 * has not started its own yet. `offset` is the room's clock minus this device's, when it knows it.
 */
export const useRestante = (deadline: number | null, offset = 0) => {
  const now = useSyncExternalStore(
    subscribe,
    () => reading,
    () => 0,
  );
  return deadline === null || now === 0
    ? null
    : Math.max(0, deadline - (now + offset));
};

export const reloj = (ms: number) => {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/** How much of the phase is left, 0 to 1, for the time bars. */
export const fraccion = (left: number | null, phaseMs: number | null) =>
  left === null || !phaseMs ? 0 : Math.min(1, left / phaseMs);

const LISTA = new Intl.ListFormat("es", { style: "long", type: "conjunction" });

export const juntar = (names: readonly string[]) => LISTA.format(names);

const PALABRAS = [
  "cero",
  "una",
  "dos",
  "tres",
  "cuatro",
  "cinco",
  "seis",
  "siete",
  "ocho",
];

/** «tres personas», «una persona». */
export const personas = (count: number) =>
  `${PALABRAS[count] ?? count} ${count === 1 ? "persona" : "personas"}`;

export const puntos = (count: number) =>
  `${count} ${count === 1 ? "punto" : "puntos"}`;

/** «3 veces», «una vez»: how often people believed someone. */
export const veces = (count: number) =>
  count === 1 ? "una vez" : `${count} veces`;

/** A person's night in one line, said to them. */
export const balance = (right: number, fooled: number) =>
  `Le atinaste a ${right} ${right === 1 ? "película" : "películas"} y ${fooled === 0 ? "nadie se creyó las tuyas" : `te creyeron ${veces(fooled)}`}.`;

export const lugarDe = (place: number) => `${place}.º lugar`;

export type Gente = Map<string, ApeSeat>;

export const genteDe = (seats: readonly ApeSeat[]): Gente =>
  new Map(seats.map((seat) => [seat.id, seat]));

export const nombres = (gente: Gente, ids: readonly string[]) =>
  juntar(ids.map((id) => gente.get(id)?.name ?? "Alguien"));

/** One line for a film already uncovered: «La inventó Beto. Le creyeron tres: +3». */
export const resumen = (gente: Gente, result: ApeResult) => {
  if (result.real) {
    const right = result.exists.length;
    return `Sí existe, es de ${result.year}. ${right === 0 ? "Nadie le atinó." : right === 1 ? "Le atinó una persona." : `Le atinaron ${PALABRAS[right] ?? right}.`}`;
  }
  const believed = result.exists.length;
  const author = gente.get(result.author)?.name ?? "alguien";
  return `La inventó ${author}. ${believed === 0 ? "Nadie le creyó." : believed === 1 ? "Le creyó una persona: +1" : `Le creyeron ${PALABRAS[believed] ?? believed}: +${believed}`}`;
};

/** A row of monstruitos for a list of seats. */
export const Caras = ({
  gente,
  ids,
  gesto = "n",
  className,
}: {
  gente: Gente;
  ids: readonly string[];
  gesto?: Gesto;
  className?: string;
}) => (
  <span
    className={className ?? "ape-caras"}
    data-muchos={ids.length > 5 ? "" : undefined}
  >
    {ids.map((id) => {
      const seat = gente.get(id);
      return seat ? (
        <Monstruito
          key={id}
          critter={seat.critter}
          seat={seat.seat}
          gesto={gesto}
          busto
        />
      ) : null;
    })}
  </span>
);

export const Palomita = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="jg-ic ape-ic">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

/** The time bar at the bottom of a screen. */
export const Barra = ({
  left,
  phaseMs,
}: {
  left: number | null;
  phaseMs: number | null;
}) =>
  left === null ? null : (
    <span
      className="ape-barra"
      aria-hidden="true"
      // The last five seconds: the line turns and beats.
      data-apuro={left <= 5000 ? "" : undefined}
    >
      <span style={{ width: `${fraccion(left, phaseMs) * 100}%` }} />
    </span>
  );
