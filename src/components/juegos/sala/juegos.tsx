"use client";

import type { ComponentType } from "react";
import { APocoExisteSalaPantalla, APocoExisteSalaTelefono } from "@/components/juegos/a-poco-existe/EnSala";
import { AsiPantalla } from "@/components/juegos/asi-le-pusieron/Pantalla";
import { AsiTelefono } from "@/components/juegos/asi-le-pusieron/Telefono";
import { MayorPantalla, MayorTelefono } from "@/components/juegos/grupo/MayorSala";
import { APE_GAME_ID } from "@/lib/juegos/a-poco-existe/core";
import { ASI_ID } from "@/lib/juegos/asi-le-pusieron/core";
import { MAYOR_SALA_ID } from "@/lib/juegos/grupo/sala";
import type { PropsPantalla, PropsTelefono } from "@/lib/juegos/sala/contrato";

/**
 * The two components of each game a room can play (FIL-107, FIL-121, FIL-124), under the same id as its entry in
 * `src/lib/juegos/sala/juegos.ts`. `tinte` is the game's color: its card in the menu and the light behind its screens.
 */
export type PiezasDeJuego = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each game has its own view and actions
  Pantalla: ComponentType<PropsPantalla<any>>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each game has its own view and actions
  Telefono: ComponentType<PropsTelefono<any, any>>;
  tinte: string;
};

export const PIEZAS: Record<string, PiezasDeJuego> = {
  [ASI_ID]: { Pantalla: AsiPantalla, Telefono: AsiTelefono, tinte: "#9a5a2c" },
  [APE_GAME_ID]: { Pantalla: APocoExisteSalaPantalla, Telefono: APocoExisteSalaTelefono, tinte: "#8f3550" },
  [MAYOR_SALA_ID]: { Pantalla: MayorPantalla, Telefono: MayorTelefono, tinte: "#2f6f62" },
};

export const piezasDe = (id: string | null | undefined) => (id ? PIEZAS[id] : undefined);
