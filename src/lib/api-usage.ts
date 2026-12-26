import { sql } from "drizzle-orm";
import { apiUsage, db } from "@/db";
import { scheduleOnceAfterResponse } from "@/lib/after-response";

/**
 * Admin panel (FIL-I37): counts real network calls to OMDb and TMDB per UTC day in `ApiUsage`.
 * Callers bump it right after `fetch` answers, so cache hits (`unstable_cache`) never count.
 */
export type ApiProvider = "omdb" | "tmdb" | "anthropic";

/** The `ApiUsage.day` key: OMDb's free quota resets at midnight UTC. */
export const utcDay = (now: Date = new Date()) => now.toISOString().slice(0, 10);

/** Adds in SQL, never read-then-write: two server instances can bump the same row at once. */
export const bumpApiUsage = async (provider: ApiProvider, day: string, calls = 1) => {
  await db
    .insert(apiUsage)
    .values({ provider, day, count: calls })
    .onConflictDoUpdate({
      target: [apiUsage.provider, apiUsage.day],
      set: { count: sql`${apiUsage.count} + excluded."count"` },
    });
};

type ApiUsageWriter = (provider: ApiProvider, day: string, calls: number) => Promise<void>;

let writer: ApiUsageWriter = bumpApiUsage;

/** Tests only: swap the database write for a recorder; no argument restores it. */
export const setApiUsageWriterForTests = (next?: ApiUsageWriter) => {
  writer = next ?? bumpApiUsage;
  pending.clear();
};

type PendingCalls = { provider: ApiProvider; day: string; calls: number };

/** Counted but not written yet: one entry per provider and UTC day. */
const pending = new Map<string, PendingCalls>();

const addPending = (provider: ApiProvider, day: string, calls: number) => {
  const key = `${provider}|${day}`;
  pending.set(key, { provider, day, calls: (pending.get(key)?.calls ?? 0) + calls });
};

/**
 * Takes everything pending before the first await, so a call counted while a write is in flight
 * waits for its own task: never lost, never written twice. One write now carries many calls, so a
 * failed one is tried again once; then it goes back to `pending` for the next task on this instance.
 */
const writePending = async () => {
  const batch = [...pending.values()];
  pending.clear();
  await Promise.all(
    batch.map(async ({ provider, day, calls }) => {
      try {
        await writer(provider, day, calls).catch(() => writer(provider, day, calls));
      } catch {
        addPending(provider, day, calls);
      }
    }),
  );
};

/**
 * One real request reached the provider. Never blocks or breaks the caller: the write runs after
 * the response, and errors (e.g. `ApiUsage` not created yet, before 0026) are swallowed. Every
 * call asks for the write, but the first one to run takes them all (FIL-116: one per provider
 * instead of one per call); the rest find nothing left.
 */
export const recordApiCall = (provider: ApiProvider, now: Date = new Date()) => {
  addPending(provider, utcDay(now), 1);
  scheduleOnceAfterResponse(writePending);
};

// `tmdb.ts` is shared with client components and cannot import this module: it calls this hook.
(globalThis as { __filmiaRecordApiCall?: (provider: ApiProvider) => void }).__filmiaRecordApiCall = recordApiCall;
