"use server";

import { cookies } from "next/headers";
import { getLiveSessionUser } from "@/lib/session";
import { GUEST_COOKIE } from "@/lib/ver-juntos/core";
import { startGroupRound } from "@/lib/ver-juntos/group-round-store";

/** FIL-I94-3 · «Otra ronda» and «Entrar a la siguiente ronda»: any person of the room, once the result is in. */
export const otraRondaGrupo = async (roomId: string, seenRound: number): Promise<{ ok: boolean; started: boolean }> => {
  const user = await getLiveSessionUser();
  const guestKey = (await cookies()).get(GUEST_COOKIE)?.value ?? null;
  return startGroupRound(roomId, { userId: user?.id ?? null, guestKey }, seenRound);
};
