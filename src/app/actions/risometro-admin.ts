"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/admin";
import { getLiveSessionUser } from "@/lib/session";
import { readAiSetting, writeAiSetting } from "@/lib/tone/ai-store";

export type RisometroAdminResult = { ok: true; enabled: boolean } | { ok: false; error: string };

/**
 * /admin (FIL-I62-2): Jorge's switch for the AI reader. Turning it on clears a billing/auth pause
 * (he fixed the key or the credit); turning it off stops every Claude call from the next run on.
 * Admin only; anyone else gets an error and nothing changes.
 */
export const setRisometroAiAction = async (_state: RisometroAdminResult | null, formData: FormData) => {
  if (!isAdmin(await getLiveSessionUser())) return { ok: false, error: "Solo el admin puede cambiar esto." } as const;
  const enabled = formData.get("enabled") === "on";
  const current = await readAiSetting();
  await writeAiSetting({ ...current, enabled, pausedReason: enabled ? null : current.pausedReason });
  revalidatePath("/admin");
  return { ok: true, enabled } as const;
};
