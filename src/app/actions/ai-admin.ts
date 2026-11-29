"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/admin";
import { readAiSwitch, writeAiSwitch } from "@/lib/ai/store";
import { flipAiSwitch } from "@/lib/ai/switch";
import { getLiveSessionUser } from "@/lib/session";

export type AiAdminResult = { ok: true; enabled: boolean } | { ok: false; error: string };

/**
 * /admin (FIL-55): Jorge's switch for every use of the Claude API. Turning it on clears a
 * billing/auth pause (he fixed the key or the credit); turning it off stops every Claude call from
 * the next request or nightly run on. Admin only; anyone else gets an error and nothing changes.
 */
export const setAiEnabledAction = async (_state: AiAdminResult | null, formData: FormData) => {
  if (!isAdmin(await getLiveSessionUser())) return { ok: false, error: "Solo el admin puede cambiar esto." } as const;
  const enabled = formData.get("enabled") === "on";
  await writeAiSwitch(flipAiSwitch(await readAiSwitch(), enabled));
  revalidatePath("/admin");
  return { ok: true, enabled } as const;
};
