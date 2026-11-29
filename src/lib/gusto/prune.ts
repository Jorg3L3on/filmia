import { and, inArray, lt } from "drizzle-orm";
import { db, paraTiCandidates, pickEvents } from "@/db";

/** «dealt» events older than this are pruned (FIL-I64-6): they only steer the next weeks. */
export const DEALT_KEEP_DAYS = 60;
/** Candidates not refreshed in this long are dropped; the next fill finds them again if they still fit. */
export const CANDIDATE_KEEP_DAYS = 45;

const DAY_MS = 24 * 60 * 60 * 1000;

export const pruneGusto = async (now = new Date()) => {
  const dealt = await db
    .delete(pickEvents)
    .where(and(inArray(pickEvents.kind, ["dealt"]), lt(pickEvents.createdAt, new Date(now.getTime() - DEALT_KEEP_DAYS * DAY_MS))))
    .returning({ id: pickEvents.id });
  const candidates = await db
    .delete(paraTiCandidates)
    .where(lt(paraTiCandidates.fetchedAt, new Date(now.getTime() - CANDIDATE_KEEP_DAYS * DAY_MS)))
    .returning({ userId: paraTiCandidates.userId });
  return { dealt: dealt.length, candidates: candidates.length };
};
