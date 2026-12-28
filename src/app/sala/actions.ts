"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { juegoLimitError } from "@/lib/juegos/rate-limit";
import { salas } from "@/lib/juegos/sala/salas";
import type { Entrada, Respuesta } from "@/lib/juegos/sala/store";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { RATE_LIMITS, RATE_LIMIT_MESSAGE, checkRateLimit, clientIp } from "@/lib/rate-limit";
import { postgresRateLimitStore } from "@/lib/rate-limit-store";
import { getLiveSessionUser, requireUserId } from "@/lib/session";

/**
 * The game room's writes (FIL-107). The phones have no account: what says who they are is the
 * token of their seat, which every action checks. Only opening a room asks for a session.
 */

/** Why a room did not open. With `abierta`, the person has another one open that the page did not know about. */
export type SalaSinAbrir = { ok: false; error: string; abierta?: string };

/**
 * «Abrir sala» in Extras: a new room on this screen, the one everybody will look at. Opening one
 * closes the one before, with everybody in it, so `cierra` is the room the person was told about:
 * any other one open stays open and comes back in the answer (FIL-142).
 */
export const abrirSala = async (juegoId: string | null, cierra: string | null = null): Promise<SalaSinAbrir> => {
  const userId = await requireUserId();
  const abierta = await salas.mia(userId);
  if (abierta && abierta !== cierra) return { ok: false, error: "Ya tienes una sala abierta.", abierta };
  const limite = await juegoLimitError(RATE_LIMITS.juegoStartAccount, userId);
  if (limite) return { ok: false, error: limite };
  const clave = await salas.abre(userId, juegoId);
  if (!clave) return { ok: false, error: "No pudimos abrir la sala. Intenta de nuevo." };
  // Back has to find the door saying that this room is open.
  refreshAfterSave();
  redirect(`/extras/sala/${clave}`);
};

/** A phone comes in with the code and a name. Capped by IP: the page is outside the session wall. */
export const entrarASala = async (clave: string, input: { nombre: string; critter?: number }): Promise<Entrada> => {
  const limite = await checkRateLimit(postgresRateLimitStore, [{ rule: RATE_LIMITS.salaEntrarIp, subject: clientIp(await headers()) }]).catch(() => ({ ok: true as const }));
  if (!limite.ok) return { ok: false, error: RATE_LIMIT_MESSAGE };
  const user = await getLiveSessionUser();
  return salas.entra(clave, { nombre: input?.nombre, critter: input?.critter }, user?.id ?? null);
};

export const salirDeSala = async (clave: string, token: string) => salas.sale(clave, token);

export const jugarEnSala = async (clave: string, token: string, accion: unknown): Promise<Respuesta> => salas.juega(clave, token, accion);

/** The organizer's orders: from the shared screen (`token` null, their session counts) or from their own phone. */
export const mandarEnSala = async (clave: string, token: string | null, orden: unknown): Promise<Respuesta> => {
  const user = token ? null : await getLiveSessionUser();
  return salas.manda(clave, { pantalla: !token, userId: user?.id ?? null, token }, orden);
};
