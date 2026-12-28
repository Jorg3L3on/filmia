"use client";

import { useEffect, useState } from "react";

export type Medida = {
  /** What is left of the screen, and how far Safari slid it to show a field. */
  alto: number;
  corrido: number;
  teclado: boolean;
};

/** What is left of the screen once the keyboard is up, so a field and its button stay in view. */
export const useTeclado = () => {
  const [medida, setMedida] = useState<Medida | null>(null);
  useEffect(() => {
    const vista = window.visualViewport;
    if (!vista) return;
    const mide = () => {
      const nueva = { alto: vista.height, corrido: Math.max(0, vista.offsetTop), teclado: vista.height < window.innerHeight * 0.75 };
      setMedida((antes) => (antes && antes.alto === nueva.alto && antes.corrido === nueva.corrido && antes.teclado === nueva.teclado ? antes : nueva));
    };
    mide();
    vista.addEventListener("resize", mide);
    vista.addEventListener("scroll", mide);
    return () => {
      vista.removeEventListener("resize", mide);
      vista.removeEventListener("scroll", mide);
    };
  }, []);
  return medida;
};

/** With the keyboard up, brings the field being written to the middle of what is left. */
export const useCampoALaVista = (medida: Medida | null) => {
  const abierto = medida?.teclado ?? false;
  const alto = medida?.alto;
  useEffect(() => {
    if (!abierto) return;
    const lleva = () => {
      const campo = document.activeElement;
      if (campo instanceof HTMLInputElement || campo instanceof HTMLTextAreaElement) campo.scrollIntoView({ block: "center" });
    };
    const cuadro = requestAnimationFrame(lleva);
    document.addEventListener("focusin", lleva);
    return () => {
      cancelAnimationFrame(cuadro);
      document.removeEventListener("focusin", lleva);
    };
  }, [abierto, alto]);
};
