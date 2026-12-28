"use server";

import { discardUnsentReto } from "@/lib/juegos/retos/store";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { requireUserId } from "@/lib/session";

/** «Descartar»: a duel the person started and never finished. Nobody else ever saw it (FIL-142). */
export const descartarDuelo = async (retoId: string): Promise<{ ok: true } | { ok: false; error: string }> => {
  const userId = await requireUserId();
  if (typeof retoId !== "string") return { ok: false, error: "Duelo no válido." };
  const gone = await discardUnsentReto(userId, retoId);
  refreshAfterSave();
  return gone ? { ok: true } : { ok: false, error: "Ese duelo ya se mandó o ya no existe." };
};
