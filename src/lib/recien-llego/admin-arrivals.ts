import { and, count, gte, lte } from "drizzle-orm";
import { catalog, db } from "@/db";

/**
 * FIL-IDEA42 · the data of the «Recién llegó» card in /admin. Step 1 only moves FIL-I75-4's week
 * count here; step 5 adds the 14 days by platform and origin and how today's crawl went.
 */

/**
 * «Llegadas de la semana» (FIL-I75-4): catalog titles whose flatrate MX offer the daily check
 * noticed in the last seven days, the stamp «Recién llegó» reads. null when it cannot be read.
 */
export const loadWeekArrivals = async (now: Date = new Date()): Promise<number | null> => {
  const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  try {
    const [row] = await db
      .select({ value: count() })
      .from(catalog)
      .where(and(gte(catalog.availableSince, since), lte(catalog.availableSince, now)));
    return Number(row?.value ?? 0);
  } catch {
    return null;
  }
};
