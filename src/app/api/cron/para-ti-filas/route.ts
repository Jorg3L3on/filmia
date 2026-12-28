import { timingSafeEqual } from "node:crypto";
import { gte, max } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, paraTiFilas, users } from "@/db";
import { filtroDe, rehacerFilas } from "@/lib/filas/store";
import { parseParaTiPrefs } from "@/lib/pide/prefs";
import { runPool } from "@/lib/run-pool";
import { parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const CONCURRENCY = 2;
const START_BUDGET_MS = 240_000;
const FRESH_MS = 12 * 60 * 60 * 1000;
/** Someone who has not opened Filmia in two weeks gets their rows when they come back. */
const ACTIVE_MS = 14 * 24 * 60 * 60 * 1000;

const isAuthorizedCron = (request: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return received.length === expected.length && timingSafeEqual(received, expected);
};

/**
 * Vercel Cron, after the night's arrivals and releases: Para ti's rows for whoever uses Filmia, so
 * the morning's first visit only reads them. The oldest go first. No Claude call.
 */
export const GET = async (request: Request) => {
  if (!isAuthorizedCron(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const startedAt = Date.now();
  const [active, made] = await Promise.all([
    db.select({ id: users.id, platforms: users.streamingPlatforms, prefs: users.paraTiPrefs }).from(users).where(gte(users.lastActiveAt, new Date(startedAt - ACTIVE_MS))),
    db.select({ userId: paraTiFilas.userId, at: max(paraTiFilas.createdAt) }).from(paraTiFilas).groupBy(paraTiFilas.userId),
  ]);
  const madeAt = new Map(made.map((row) => [row.userId, row.at?.getTime() ?? 0]));
  const queue = [...active].sort((a, b) => (madeAt.get(a.id) ?? 0) - (madeAt.get(b.id) ?? 0));
  const summary = { users: queue.length, made: 0, skipped: 0, deferred: 0, failed: 0 };
  await runPool(queue, CONCURRENCY, async (user) => {
    if (startedAt - (madeAt.get(user.id) ?? 0) < FRESH_MS) {
      summary.skipped++;
      return;
    }
    if (Date.now() - startedAt > START_BUDGET_MS) {
      summary.deferred++;
      return;
    }
    try {
      await rehacerFilas(user.id, filtroDe(parseParaTiPrefs(user.prefs), parseStoredStreamingPlatforms(user.platforms)));
      summary.made++;
    } catch {
      summary.failed++;
    }
  });
  return NextResponse.json(summary);
};
