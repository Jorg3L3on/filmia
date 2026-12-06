/**
 * FIL-39 · what an action answers when the row it should change is no longer there (another tab
 * removed it, the person left, the link expired). Returned, not thrown: production hides the text
 * of a thrown error, and the screen should say what happened instead of «Guardado».
 */
export type GoneResult = { ok: false; gone: true; error: string };

export const gone = (error: string): GoneResult => ({ ok: false, gone: true, error });

export const isGone = (value: unknown): value is GoneResult =>
  typeof value === "object" && value !== null && (value as Partial<GoneResult>).gone === true && typeof (value as Partial<GoneResult>).error === "string";

export const GONE_COPY = {
  watchlistItem: "Ya no está en Quiero ver.",
  member: "Esa persona ya no está en la lista.",
  invite: "Ese link ya no existe.",
  pushSubscription: "Ese aviso ya no estaba activo.",
} as const;
