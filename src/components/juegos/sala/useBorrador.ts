"use client";

import { useEffect, useState } from "react";
import { dropDraft, keepDraft, readDraft } from "@/lib/form-draft";

/**
 * A text being written in a room, kept through a reload (FIL-156): the seat and the clock already came
 * back, the words did not. Leaving the step (sent, or out of time) forgets it; a reload does not.
 */
export const useBorrador = (paso: string, maximo: number) => {
  const llave = `sala:${paso}`;
  // The room only draws a step once it has its state, never on the server: reading the tab here is safe.
  const [texto, setTexto] = useState(() => [...(readDraft(llave)?.texto ?? "")].slice(0, maximo).join(""));
  useEffect(() => {
    if (!texto) return;
    keepDraft(llave, { texto });
    return () => dropDraft(llave);
  }, [llave, texto]);
  return [texto, setTexto] as const;
};
