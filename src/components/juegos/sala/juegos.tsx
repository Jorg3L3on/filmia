"use client";

import type { ComponentType } from "react";
import { AsiPantalla } from "@/components/juegos/asi-le-pusieron/Pantalla";
import { AsiTelefono } from "@/components/juegos/asi-le-pusieron/Telefono";
import { ASI_ID } from "@/lib/juegos/asi-le-pusieron/core";
import type { PropsPantalla, PropsTelefono } from "@/lib/juegos/sala/contrato";

/**
 * The two components of each game a room can play (FIL-107), under the same id as its entry in
 * `src/lib/juegos/sala/juegos.ts`. `color` and `tinta` paint the game in the menu.
 */
export type PiezasDeJuego = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each game has its own view and actions
  Pantalla: ComponentType<PropsPantalla<any>>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each game has its own view and actions
  Telefono: ComponentType<PropsTelefono<any, any>>;
  color: string;
  tinta: string;
};

export const PIEZAS: Record<string, PiezasDeJuego> = {
  [ASI_ID]: { Pantalla: AsiPantalla, Telefono: AsiTelefono, color: "#ffd874", tinta: "#241a02" },
};

export const piezasDe = (id: string | null | undefined) => (id ? PIEZAS[id] : undefined);
