import { and, inArray, lt } from "drizzle-orm";
import { db, pickEvents } from "@/db";

/** «dealt» events older than this are pruned (FIL-I64-6): they only steer the next weeks. */
export const DEALT_KEEP_DAYS = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

export const pruneGusto = async (now = new Date()) => {
  const dealt = await db
    .delete(pickEvents)
    .where(and(inArray(pickEvents.kind, ["dealt"]), lt(pickEvents.createdAt, new Date(now.getTime() - DEALT_KEEP_DAYS * DAY_MS))))
    .returning({ id: pickEvents.id });
  // FIL-I65-6: ParaTiCandidate is no longer written (its drop is a debt ticket); nothing to prune there.
  return { dealt: dealt.length };
};
