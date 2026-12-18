import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runPlatformCrawl } from "@/lib/recien-llego/crawl";
import { isTmdbConfigured } from "@/lib/tmdb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** No new page starts after this, so the last TMDB call ends well before 300 s. */
const BUDGET_MS = 220_000;

const isAuthorizedCron = (request: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return false;
  }

  const received = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return received.length === expected.length && timingSafeEqual(received, expected);
};

/**
 * Vercel Cron (08:30 UTC, before watch-providers; again at 11:30 UTC): FIL-IDEA42's daily crawl of
 * each platform's catalog in Mexico. Each call walks under the budget and saves its cursor; the
 * second call of the day goes on where the first stopped and answers `ran: false` once the day is
 * settled (complete, baseline or partial).
 */
export const GET = async (request: Request) => {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!isTmdbConfigured()) {
    return NextResponse.json({ error: "tmdb_not_configured" }, { status: 503 });
  }

  return NextResponse.json(await runPlatformCrawl({ budgetMs: BUDGET_MS }));
};
