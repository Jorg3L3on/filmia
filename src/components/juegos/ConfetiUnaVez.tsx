"use client";

import { useEffect, useState } from "react";
import { Confeti } from "@/components/juegos/piezas/Piezas";
import { recuerda, recuerdo } from "@/lib/juegos/recuerdo";

/** How long it falls before it leaves the numbers alone. */
const CAE_MS = 4500;

/** The confetti of a duel won: the first time its result opens on this phone, and never again. */
export const ConfetiUnaVez = ({ clave, count }: { clave: string; count: number }) => {
  const [cae, setCae] = useState(false);
  useEffect(() => {
    const llave = `duelo-festejado:${clave}`;
    const frame = window.requestAnimationFrame(() => {
      if (recuerdo(llave)) return;
      recuerda(llave, "1");
      setCae(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [clave]);
  useEffect(() => {
    if (!cae) return;
    const timer = window.setTimeout(() => setCae(false), CAE_MS);
    return () => window.clearTimeout(timer);
  }, [cae]);
  return cae ? <Confeti count={count} /> : null;
};
