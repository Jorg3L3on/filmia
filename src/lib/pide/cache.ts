import { createHash } from "node:crypto";
import { and, count, eq, gt, lt, max } from "drizzle-orm";
import { db, pideCache, titles } from "@/db";
import type { PideDeps } from "@/lib/pide/engine";
import { parsePideAnswer, PIDE_RULES_VERSION, proposalOf, type PideProposal } from "@/lib/pide/request";

/**
 * FIL-95 · the same Para ti request from the same person, with the same library, is answered with
 * what Claude proposed a moment ago instead of asking again. Only Claude's proposals are kept,
 * under a hash of the request: the words typed are never stored. A reused answer still goes
 * through the Mexico check and the watched/dismissed filter like a fresh one.
 */

export const PIDE_CACHE_HOURS = 6;
const TTL_MS = PIDE_CACHE_HOURS * 60 * 60 * 1000;

export type PideCacheStore = {
  read: (hash: string, now: Date) => Promise<PideProposal[] | null>;
  write: (hash: string, picks: readonly PideProposal[], now: Date) => Promise<void>;
};

/** What makes two requests the same: words (normalised), kind, what was said and shown, the library, and «Mis plataformas». */
export const pideFingerprint = (
  request: { text: string; kind: string; history: readonly string[]; shown: readonly string[]; scope?: string },
  libraryVersion: string,
) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        request.text.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim(),
        request.kind,
        request.history.map((item) => item.trim().toLowerCase()),
        request.shown.map((item) => item.trim().toLowerCase()),
        libraryVersion,
        // «Mis plataformas» asks Claude a different question (FIL-128); "all" keeps the old hash.
        ...(request.scope === "mine" ? ["mine"] : []),
        `reglas:${PIDE_RULES_VERSION}`,
      ]),
    )
    .digest("hex");

/** The person's library as a version: how many titles and the last change among them. */
export const loadLibraryVersion = async (userId: string): Promise<string> => {
  const [row] = await db.select({ n: count(), last: max(titles.updatedAt) }).from(titles).where(eq(titles.userId, userId));
  return `${row?.n ?? 0}:${row?.last ? new Date(row.last).getTime() : 0}`;
};

export const dbPideCache = (userId: string): PideCacheStore => ({
  read: async (hash, now) => {
    const since = new Date(now.getTime() - TTL_MS);
    const [row] = await db
      .select({ picks: pideCache.picks })
      .from(pideCache)
      .where(and(eq(pideCache.userId, userId), eq(pideCache.hash, hash), gt(pideCache.createdAt, since)))
      .limit(1);
    if (!row || !Array.isArray(row.picks)) return null;
    const picks = row.picks.flatMap((item): PideProposal[] => {
      const record = item as Record<string, unknown>;
      const proposal = proposalOf({ title: record.title, original_title: record.originalTitle, year: record.year, kind: record.kind === "SERIES" ? "serie" : "pelicula", why: record.why, es_la_que_busca: record.match === true });
      return proposal ? [proposal] : [];
    });
    return picks.length > 0 ? picks : null;
  },
  write: async (hash, picks, now) => {
    // Old rows go while writing: nothing past its hours is ever read.
    await db.delete(pideCache).where(lt(pideCache.createdAt, new Date(now.getTime() - TTL_MS)));
    await db
      .insert(pideCache)
      .values({ userId, hash, picks: [...picks], createdAt: now })
      .onConflictDoUpdate({ target: [pideCache.userId, pideCache.hash], set: { picks: [...picks], createdAt: now } });
  },
});

/**
 * `ask` with the cache in front of its first call. A hit replays the stored proposals through the
 * same `onItem` and answer the engine already reads; a miss asks Claude and stores what it
 * proposed. The retry (a second call) always asks Claude. With the AI switch off nothing is read
 * or written: `enabled` is false and `ask` is returned as is.
 */
export const withPideCache = (ask: PideDeps["ask"], options: { enabled: boolean; hash: string; store: PideCacheStore; now?: () => Date }): PideDeps["ask"] => {
  if (!options.enabled) return ask;
  const now = options.now ?? (() => new Date());
  let first = true;
  return async (params, onItem) => {
    if (!first) return ask(params, onItem);
    first = false;
    const hit = await options.store.read(options.hash, now()).catch(() => null);
    if (hit) {
      for (const proposal of hit) {
        onItem({ title: proposal.title, original_title: proposal.originalTitle, year: proposal.year, kind: proposal.kind === "SERIES" ? "serie" : "pelicula", why: proposal.why, es_la_que_busca: proposal.match === true });
      }
      return null;
    }
    const text = await ask(params, onItem);
    const picks = parsePideAnswer(text);
    if (picks && picks.length > 0) await options.store.write(options.hash, picks, now()).catch(() => undefined);
    return text;
  };
};
