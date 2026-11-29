import { eq } from "drizzle-orm";
import { cache } from "react";
import { db, userTaste } from "@/db";
import { parseCorrections, type Correction } from "@/lib/gusto/corrections";
import { parseNeverList, type NeverEntry } from "@/lib/gusto/never-list";

/**
 * «Tu gusto» storage (FIL-I64-2): one `UserTaste` row per person, created on the first write.
 * Reads are per request (React `cache`); every write replaces the whole jsonb it touches.
 */

export type StoredTaste = {
  neverList: NeverEntry[];
  corrections: Correction[];
  portrait: unknown;
  portraitSource: "rules" | "ai" | null;
  portraitAt: Date | null;
  signalsAtPortrait: number;
};

const EMPTY: StoredTaste = {
  neverList: [],
  corrections: [],
  portrait: null,
  portraitSource: null,
  portraitAt: null,
  signalsAtPortrait: 0,
};

export const loadUserTaste = cache(async (userId: string): Promise<StoredTaste> => {
  const row = await db.query.userTaste.findFirst({ where: eq(userTaste.userId, userId) });
  if (!row) return EMPTY;
  return {
    neverList: parseNeverList(row.neverList),
    corrections: parseCorrections(row.corrections),
    portrait: row.portrait ?? null,
    portraitSource: row.portraitSource === "ai" ? "ai" : row.portraitSource === "rules" ? "rules" : null,
    portraitAt: row.portraitAt,
    signalsAtPortrait: row.signalsAtPortrait,
  };
});

/** The never-list alone, without React's request cache (crons, scripts). */
export const readNeverList = async (userId: string): Promise<NeverEntry[]> => {
  const row = await db.query.userTaste.findFirst({ where: eq(userTaste.userId, userId), columns: { neverList: true } });
  return parseNeverList(row?.neverList);
};

const upsert = async (userId: string, set: Partial<typeof userTaste.$inferInsert>) => {
  const now = new Date();
  await db
    .insert(userTaste)
    .values({ userId, ...set, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: userTaste.userId, set: { ...set, updatedAt: now } });
};

/** Read, change and write the never-list. */
export const updateNeverList = async (
  userId: string,
  change: (list: NeverEntry[]) => NeverEntry[],
): Promise<NeverEntry[]> => {
  const current = await readNeverList(userId);
  const next = change(current);
  await upsert(userId, { neverList: next });
  return next;
};

/** Read, change and write the corrections. */
export const updateCorrections = async (
  userId: string,
  change: (list: Correction[]) => Correction[],
): Promise<Correction[]> => {
  const row = await db.query.userTaste.findFirst({ where: eq(userTaste.userId, userId), columns: { corrections: true } });
  const next = change(parseCorrections(row?.corrections));
  await upsert(userId, { corrections: next });
  return next;
};

/** Write a portrait (FIL-I64-3). */
export const savePortrait = async (
  userId: string,
  portrait: unknown,
  source: "rules" | "ai",
  signals: number,
  now = new Date(),
) => {
  await upsert(userId, { portrait, portraitSource: source, portraitAt: now, signalsAtPortrait: signals });
};
