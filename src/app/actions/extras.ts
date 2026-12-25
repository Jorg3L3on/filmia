"use server";

import { jugarDesdePortada, type JugadaResultado } from "@/lib/juegos/portada-jugada";
import { requireUserId } from "@/lib/session";

/**
 * A daily's move made on the portada of Extras (FIL-104). No refreshAfterSave, as in the games: it
 * would draw the next daily over the answer the person is still reading.
 */
export const jugarEnExtras = async (id: string, day: string, step: number, jugada: unknown): Promise<JugadaResultado> => {
  const userId = await requireUserId();
  return jugarDesdePortada(userId, { id, day, step, jugada });
};
