"use server";

import { revalidatePath } from "next/cache";
import { addCorrection, isValidCorrection } from "@/lib/gusto/corrections";
import { removeEntry, upsertEntry, validEntry } from "@/lib/gusto/never-list";
import { updateCorrections, updateNeverList } from "@/lib/gusto/store";
import { forgetParaTiCaches } from "@/lib/para-ti/store";
import { requireUserId } from "@/lib/session";
import { scheduleTonightRecompute } from "@/lib/tonight-store";

/**
 * «Tu gusto» writes (FIL-I64-2), for the signed-in person only. Every change to the never-list
 * reaches Para ti on the next read (the loader reads it per request) and Hoy on its next recompute.
 */

export type GustoActionResult = { ok: true } | { ok: false; error: string };

const refresh = (userId: string) => {
  forgetParaTiCaches();
  scheduleTonightRecompute(userId);
  revalidatePath("/perfil/gusto");
  revalidatePath("/perfil");
  revalidatePath("/para-ti");
  revalidatePath("/");
};

export type NeverAnswer = "confirm" | "reject" | "remove";

/**
 * «Nunca me muestres esto» (confirm), «Sí me interesa» (reject) and «Quitar» (remove) on one entry;
 * also «Agregar» from the sheet and the Bienvenida step (confirm, by the person).
 */
export const answerNever = async (type: string, value: string, answer: NeverAnswer): Promise<GustoActionResult> => {
  const userId = await requireUserId();
  const entry = validEntry(type, value);
  if (!entry || !["confirm", "reject", "remove"].includes(answer)) {
    return { ok: false, error: "No entendimos ese cambio." };
  }
  const now = new Date();
  await updateNeverList(userId, (list) =>
    answer === "remove"
      ? removeEntry(list, entry, now)
      : upsertEntry(list, { ...entry, source: "person", state: answer === "confirm" ? "confirmed" : "rejected" }, now),
  );
  refresh(userId);
  return { ok: true };
};

/** Several entries at once (Bienvenida «¿Qué no ves nunca?»): each one confirmed by the person. */
export const confirmNeverEntries = async (entries: ReadonlyArray<{ type: string; value: string }>): Promise<GustoActionResult> => {
  const userId = await requireUserId();
  if (!Array.isArray(entries) || entries.length > 20) {
    return { ok: false, error: "No entendimos ese cambio." };
  }
  const valid = entries.flatMap((item) => {
    const entry = validEntry(item?.type, item?.value);
    return entry ? [entry] : [];
  });
  if (valid.length === 0) return { ok: true };
  const now = new Date();
  await updateNeverList(userId, (list) =>
    valid.reduce((acc, entry) => upsertEntry(acc, { ...entry, source: "person", state: "confirmed" }, now), list),
  );
  refresh(userId);
  return { ok: true };
};

/** «No es cierto» on a line of «Lo tuyo» or «Quieres explorar»: it is never shown again. */
export const correctGusto = async (section: string, key: string): Promise<GustoActionResult> => {
  const userId = await requireUserId();
  if (!isValidCorrection(section, key)) {
    return { ok: false, error: "No entendimos ese cambio." };
  }
  await updateCorrections(userId, (list) => addCorrection(list, section, key, new Date()));
  revalidatePath("/perfil/gusto");
  revalidatePath("/perfil");
  return { ok: true };
};
