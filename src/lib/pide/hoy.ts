import { eq } from "drizzle-orm";
import { db, paraTiHoy } from "@/db";
import { mexicoDay } from "@/lib/pide/day";
import type { PideTitle } from "@/lib/pide/engine";
import { readStoredTitles } from "@/lib/pide/pedidos";

/**
 * FIL-I66 · «Para ti hoy»: the picks Claude made for the person today. Para ti opens on them; the
 * first visit of the day asks Claude once and stores the answer here. Read back without anything
 * the person watched or dismissed since. FIL-128: «Otra tanda» adds to the same day.
 */

export { mexicoDay };

export const HOY_KEEP = 16;
/** Today's deck with every «Otra tanda» the person asked for. */
export const HOY_MAX = 64;

/** Today's stored picks, minus `excluded` keys; null when there are none for today. */
export const loadHoy = async (userId: string, excluded: ReadonlySet<string>, now = new Date()): Promise<PideTitle[] | null> => {
  const row = await db.query.paraTiHoy.findFirst({ where: eq(paraTiHoy.userId, userId) });
  if (!row || row.day !== mexicoDay(now)) return null;
  const titles = readStoredTitles(row.titles).filter((title) => !excluded.has(title.key));
  return titles.length > 0 ? titles : null;
};

export const saveHoy = async (userId: string, titles: readonly PideTitle[], now = new Date()) => {
  const values = { userId, day: mexicoDay(now), titles: titles.slice(0, HOY_KEEP), createdAt: now };
  await db.insert(paraTiHoy).values(values).onConflictDoUpdate({ target: paraTiHoy.userId, set: { day: values.day, titles: values.titles, createdAt: now } });
};

/** «Otra tanda»: more picks for the same day, after the ones already there; a new day starts over. */
export const appendHoy = async (userId: string, titles: readonly PideTitle[], now = new Date()) => {
  const day = mexicoDay(now);
  const row = await db.query.paraTiHoy.findFirst({ where: eq(paraTiHoy.userId, userId) });
  const before = row && row.day === day ? readStoredTitles(row.titles) : [];
  const known = new Set(before.map((title) => title.key));
  const all = [...before, ...titles.filter((title) => !known.has(title.key))].slice(0, HOY_MAX);
  await db.insert(paraTiHoy).values({ userId, day, titles: all, createdAt: now }).onConflictDoUpdate({ target: paraTiHoy.userId, set: { day, titles: all } });
};
