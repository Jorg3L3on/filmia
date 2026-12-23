import { cookies } from "next/headers";
import { getLiveSessionUser } from "@/lib/session";
import { GUEST_COOKIE } from "@/lib/ver-juntos/core";
import type { Viewer } from "@/lib/ver-juntos/group-result-store";

export const currentViewer = async (): Promise<Viewer> => {
  const user = await getLiveSessionUser();
  return { userId: user?.id ?? null, guestKey: (await cookies()).get(GUEST_COOKIE)?.value ?? null };
};
