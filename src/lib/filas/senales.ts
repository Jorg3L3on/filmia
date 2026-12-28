import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, paraTiSenal } from "@/db";
import type { Senal } from "@/lib/filas/types";

/**
 * What the person tells Para ti about its rows, over Postgres: more, less, rest, and the days they
 * passed a row by. Everything is theirs: «Tu gusto» lists it and can erase it.
 */

const DIA = 24 * 60 * 60 * 1000;
export const DESCANSO_DIAS = 14;
/** A row left untouched this many days in a row rests by itself. */
export const PASOS_MAX = 3;

export type SenalGuardada = Senal & { label: string; pasos: number };

export const loadSenales = async (userId: string): Promise<SenalGuardada[]> =>
  (await db.select().from(paraTiSenal).where(eq(paraTiSenal.userId, userId)).orderBy(desc(paraTiSenal.updatedAt))).map((row) => ({
    key: row.key,
    label: row.label,
    gusto: row.gusto > 0 ? 1 : row.gusto < 0 ? -1 : 0,
    restUntil: row.restUntil,
    pasos: row.pasos,
  }));

const write = (userId: string, key: string, label: string, set: { gusto?: number; restUntil?: Date | null }, now: Date) =>
  db
    .insert(paraTiSenal)
    .values({ userId, key, label, ...set, updatedAt: now })
    .onConflictDoUpdate({ target: [paraTiSenal.userId, paraTiSenal.key], set: { label, ...set, updatedAt: now } });

/** «Más de esto» / «Menos de esto»; 0 takes it back. */
export const setGusto = async (userId: string, key: string, label: string, gusto: -1 | 0 | 1, now = new Date()) => {
  await write(userId, key, label, { gusto }, now);
};

/** «Descansar esta fila»: two weeks out; `false` brings it back. */
export const setDescanso = async (userId: string, key: string, label: string, rest: boolean, now = new Date()) => {
  await write(userId, key, label, { restUntil: rest ? new Date(now.getTime() + DESCANSO_DIAS * DIA) : null }, now);
};

/** Rows that were on screen: the touched ones start over, the others add one day (once a day). */
export const anotarVistas = async (userId: string, rows: ReadonlyArray<{ key: string; label: string; touched: boolean }>, day: string, now = new Date()) => {
  const touched = rows.filter((row) => row.touched).map((row) => row.key);
  const passed = rows.filter((row) => !row.touched);
  if (touched.length > 0) {
    await db.update(paraTiSenal).set({ pasos: 0, pasoDay: day }).where(and(eq(paraTiSenal.userId, userId), inArray(paraTiSenal.key, touched)));
  }
  if (passed.length === 0) return;
  const until = new Date(now.getTime() + DESCANSO_DIAS * DIA);
  const due = sql`${paraTiSenal.pasos} + 1 >= ${PASOS_MAX}`;
  await db
    .insert(paraTiSenal)
    .values(passed.map((row) => ({ userId, key: row.key, label: row.label, pasos: 1, pasoDay: day, updatedAt: now })))
    .onConflictDoUpdate({
      target: [paraTiSenal.userId, paraTiSenal.key],
      set: {
        pasos: sql`case when ${due} then 0 else ${paraTiSenal.pasos} + 1 end`,
        restUntil: sql`case when ${due} then ${until.toISOString()}::timestamp else ${paraTiSenal.restUntil} end`,
        pasoDay: day,
      },
      setWhere: sql`${paraTiSenal.pasoDay} is distinct from ${day}`,
    });
};

export const borrarSenal = async (userId: string, key: string) => {
  await db.delete(paraTiSenal).where(and(eq(paraTiSenal.userId, userId), eq(paraTiSenal.key, key)));
};

export const borrarSenales = async (userId: string) => {
  await db.delete(paraTiSenal).where(eq(paraTiSenal.userId, userId));
};
