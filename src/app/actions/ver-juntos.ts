"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getLiveSessionUser, requireUserId } from "@/lib/session";
import { createRoomInvite, GUEST_COOKIE, joinRoomByToken, newGuestKey } from "@/lib/ver-juntos/invite";
import { ROOM_TTL_HOURS, VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";

/** FIL-I68-2 · «Crear sala»: the link is returned once; only its hash is stored. */
export const createRoomAction = async (): Promise<{ path: string; expiresAt: string }> => {
  const userId = await requireUserId();
  const made = await createRoomInvite(userId);
  return { path: made.path, expiresAt: made.expiresAt.toISOString() };
};

/** «Empezar»: whoever opened the link, with or without an account, takes the one place. */
export const joinRoomAction = async (token: string) => {
  const user = await getLiveSessionUser();
  const jar = await cookies();
  const guestKey = user ? null : (jar.get(GUEST_COOKIE)?.value ?? newGuestKey());
  const result = await joinRoomByToken(token, { userId: user?.id, guestKey });
  if (!result.ok) {
    redirect(`/unirse-sala/${token}`);
  }
  if (guestKey) {
    jar.set(GUEST_COOKIE, guestKey, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ROOM_TTL_HOURS * 3600 * 2,
    });
  }
  redirect(`${VER_JUNTOS_PATH}/deslizar`);
};
