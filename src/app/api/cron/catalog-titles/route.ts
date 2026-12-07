import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runCatalogTitleBackfillCron } from "@/lib/catalog-title-backfill-store";
import { isTmdbConfigured } from "@/lib/tmdb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** No new batch starts after this, so the last one (20 TMDB calls) ends well before 300 s. */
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
 * Vercel Cron (10:30 UTC, after cine): fills in Mexican + original titles on Catalog rows
 * saved before FIL-I48-1 (FIL-70). Each run continues after the saved cursor; once the
 * whole catalog is walked it answers `done_already` and calls nothing.
 */
export const GET = async (request: Request) => {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!isTmdbConfigured()) {
    return NextResponse.json({ error: "tmdb_not_configured" }, { status: 503 });
  }

  const result = await runCatalogTitleBackfillCron({ budgetMs: BUDGET_MS });
  const { state, ...run } = result;
  return NextResponse.json({ ...run, cursor: state.cursor, total: state });
};
