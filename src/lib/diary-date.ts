import { isoDateToUtcNoon } from "@/lib/dates";

export const FUTURE_DATE_ERROR = "Ese día todavía no llega. Elige hoy o un día anterior.";

/**
 * The latest calendar day it already is somewhere (UTC+14). The browser compares with the person's
 * own today; the server does not know their time zone, and someone travelling east is already in
 * tomorrow for Mexico, so it only refuses a day that has not started anywhere (FIL-145).
 */
export const latestDayAnywhere = (now = new Date()) =>
  new Date(now.getTime() + 14 * 3_600_000).toISOString().slice(0, 10);

/** A diary date (noon UTC of its day) that has not arrived anywhere yet. */
export const isFutureDiaryDate = (date: Date | null | undefined, now = new Date()) =>
  date != null && date.getTime() > isoDateToUtcNoon(latestDayAnywhere(now)).getTime();
