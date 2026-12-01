"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/admin";
import { writePideAudience, type PideAudience } from "@/lib/pide/store";
import { getLiveSessionUser } from "@/lib/session";

/** The request itself streams from /api/para-ti/pide (FIL-I66-1); this is the /admin switch. */

export type PideAudienceResult = { ok: true; audience: PideAudience } | { ok: false; error: string };

/** /admin: who sees the new Para ti (admins only, or everyone). Admin only. */
export const setPideAudienceAction = async (_state: PideAudienceResult | null, formData: FormData): Promise<PideAudienceResult> => {
  if (!isAdmin(await getLiveSessionUser())) return { ok: false, error: "Solo el admin puede cambiar esto." };
  const audience: PideAudience = formData.get("audience") === "everyone" ? "everyone" : "admins";
  await writePideAudience(audience);
  revalidatePath("/admin");
  revalidatePath("/para-ti");
  return { ok: true, audience };
};
