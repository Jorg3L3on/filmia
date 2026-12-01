import { eq } from "drizzle-orm";
import { db, paraTiHoy } from "@/db";
import type { PideTitle } from "@/lib/pide/engine";

/**
 * FIL-I66 · «Para ti hoy»: the picks Claude made for the person today. Para ti opens on them; the
 * first visit of the day asks Claude once and stores the answer here. Read back without anything
 * the person watched, saved or dismissed since.
 */

export const HOY_KEEP = 16;

/** Today's date in Mexico City, the day the picks belong to. */
export const mexicoDay = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

const isTitle = (value: unknown): value is PideTitle => {
  const item = value as Partial<PideTitle> | null;
  return Boolean(item && typeof item.key === "string" && typeof item.tmdbId === "number" && typeof item.name === "string" && item.where && typeof item.where.label === "string");
};

/** Today's stored picks, minus `excluded` keys; null when there are none for today. */
export const loadHoy = async (userId: string, excluded: ReadonlySet<string>, now = new Date()): Promise<PideTitle[] | null> => {
  const row = await db.query.paraTiHoy.findFirst({ where: eq(paraTiHoy.userId, userId) });
  if (!row || row.day !== mexicoDay(now) || !Array.isArray(row.titles)) return null;
  const titles = row.titles.filter(isTitle).filter((title) => !excluded.has(title.key));
  return titles.length > 0 ? titles : null;
};

export const saveHoy = async (userId: string, titles: readonly PideTitle[], now = new Date()) => {
  const values = { userId, day: mexicoDay(now), titles: titles.slice(0, HOY_KEEP), createdAt: now };
  await db.insert(paraTiHoy).values(values).onConflictDoUpdate({ target: paraTiHoy.userId, set: { day: values.day, titles: values.titles, createdAt: now } });
};
