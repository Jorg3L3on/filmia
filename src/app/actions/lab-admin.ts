"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/admin";
import type { LabReport } from "@/lib/lab/report";
import { runLab, storeLabReport } from "@/lib/lab/run";
import { getLiveSessionUser } from "@/lib/session";

export type LabActionResult = { ok: true; report: LabReport } | { ok: false; error: string };

/**
 * /admin «Laboratorio» (FIL-I65-1): runs the hold-out test on every account with enough saved
 * titles and keeps the counts in AppSetting `lab.last`. Admin only; anyone else gets an error and
 * nothing runs. The result is counts only (checked before it is stored).
 */
export const runLabAction = async (...args: [state: LabActionResult | null, formData: FormData]): Promise<LabActionResult> => {
  void args;
  if (!isAdmin(await getLiveSessionUser())) return { ok: false, error: "Solo el admin puede correr el laboratorio." };
  try {
    const report = await runLab();
    await storeLabReport(report);
    revalidatePath("/admin");
    return { ok: true, report };
  } catch (error) {
    console.error("[laboratorio]", error instanceof Error ? error.message : error);
    return { ok: false, error: "El laboratorio no pudo terminar. Intenta de nuevo." };
  }
};
