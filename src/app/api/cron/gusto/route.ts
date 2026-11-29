import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { gustoNightSteps } from "@/lib/gusto/night-steps";
import { runNight } from "@/lib/gusto/nightly";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Each step is skipped once 230 s have passed; nothing depends on finishing the same night. */
export const maxDuration = 300;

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
 * Vercel Cron, after «para-ti» (FIL-I64): «Tu gusto»'s night. Claude's portraits, proposals and
 * deals go through the master AI switch; the TMDB candidate fill and the prune always run.
 */
export const GET = async (request: Request) => {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  // `?noche=N` replays another night's seed window (local fills, a catch-up after a skipped night).
  const noche = Number(new URL(request.url).searchParams.get("noche"));
  const { steps, aiAvailable } = gustoNightSteps(new Date(), Number.isInteger(noche) && noche > 0 ? noche : undefined);
  return NextResponse.json(await runNight(steps, { aiAvailable }));
};
