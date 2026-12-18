import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runPlatformCrawl } from "@/lib/recien-llego/crawl";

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
 * Vercel Cron (08:30 UTC, before watch-providers): FIL-IDEA42's daily crawl of each platform's
 * catalog in Mexico. Skeleton for now: it answers `ran: false` and touches nothing.
 */
export const GET = async (request: Request) => {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  return NextResponse.json(await runPlatformCrawl({ budgetMs: BUDGET_MS }));
};
