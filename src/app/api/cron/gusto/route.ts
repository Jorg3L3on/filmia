import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { nightAiClient } from "@/lib/gusto/ai-client";
import { gustoNightSteps } from "@/lib/gusto/night-steps";
import { runNight } from "@/lib/gusto/nightly";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** The Claude loop waits up to 150 s (FIL-60), the prune after. */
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
 * Vercel Cron, the last of the day (FIL-I64): «Tu gusto»'s night. Claude's portraits go through the
 * master AI switch; the prune always runs. The old Para ti's candidate fill, proposals and deals
 * left with it (FIL-I65-6).
 */
export const GET = async (request: Request) => {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { steps, aiAvailable } = gustoNightSteps(new Date(), undefined, await nightAiClient());
  return NextResponse.json(await runNight(steps, { aiAvailable }));
};
