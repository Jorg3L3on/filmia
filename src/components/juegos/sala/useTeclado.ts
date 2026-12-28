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
      // Safari shrinks `innerHeight` too once it slides the page, so the whole height comes from the document.
      const entero = Math.max(window.innerHeight, document.documentElement.clientHeight);
      const nueva = { alto: vista.height, corrido: Math.max(0, vista.offsetTop), teclado: vista.height < entero * 0.75 };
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
    // Safari slides the page on its own while the keyboard comes up, so the field is brought back once it settles.
    let citas: number[] = [];
    const sigue = () => {
      citas.forEach((cita) => window.clearTimeout(cita));
      citas = [0, 150, 400, 800].map((ms) => window.setTimeout(lleva, ms));
    };
    sigue();
    document.addEventListener("focusin", sigue);
    return () => {
      citas.forEach((cita) => window.clearTimeout(cita));
      document.removeEventListener("focusin", sigue);
    };
  }, [abierto, alto]);
};
