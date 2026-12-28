"use server";

import { isAdmin } from "@/lib/admin";
import { limitsFromForm, type AiLimits } from "@/lib/ai/limits";
import { readAiLimits, readAiSwitch, writeAiLimits, writeAiSwitch } from "@/lib/ai/store";
import { flipAiSwitch } from "@/lib/ai/switch";
import { refreshAfterSave } from "@/lib/refresh-after-save";
import { getLiveSessionUser } from "@/lib/session";

export type AiAdminResult = { ok: true; enabled: boolean } | { ok: false; error: string };

/**
 * /admin (FIL-55): Jorge's switch for every use of the Claude API. Turning it on clears a
 * billing/auth pause (he fixed the key or the credit); turning it off stops every Claude call from
 * the next request or nightly run on. Admin only; anyone else gets an error and nothing changes.
 */
export const setAiEnabledAction = async (_state: AiAdminResult | null, formData: FormData): Promise<AiAdminResult> => {
  if (!isAdmin(await getLiveSessionUser())) return { ok: false, error: "Solo el admin puede cambiar esto." } as const;
  const enabled = formData.get("enabled") === "on";
  await writeAiSwitch(flipAiSwitch(await readAiSwitch(), enabled));
  refreshAfterSave();
  return { ok: true, enabled } as const;
};

export type AiLimitsResult = { ok: true; limits: AiLimits } | { ok: false; error: string };

/**
 * /admin (FIL-56): Jorge's limits for each nightly Claude job, and whether they apply. Values are
 * clamped (never below 100 tokens or 0 requests, never above the model and batch ceilings); a
 * blank field keeps its current value. Admin only.
 */
export const setAiLimitsAction = async (_state: AiLimitsResult | null, formData: FormData): Promise<AiLimitsResult> => {
  if (!isAdmin(await getLiveSessionUser())) return { ok: false, error: "Solo el admin puede cambiar esto." };
  const limits = limitsFromForm(formData, await readAiLimits());
  await writeAiLimits(limits);
  refreshAfterSave();
  return { ok: true, limits };
};
