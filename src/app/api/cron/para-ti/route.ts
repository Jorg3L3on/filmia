import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runAdnAgreement, runAdnReader } from "@/lib/adn/store";
import { nightAiClient } from "@/lib/gusto/ai-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Reading which titles are due walks the whole catalog: room for a slow night. */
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
 * Vercel Cron, the last of the day: Para ti's ADN (FIL-I65-2). Claude reads the traits of every
 * catalog title that has no current reading, then a second model checks a fixed sample once. With
 * AI off, paused or without a key nothing is sent. The mood pools and the tone reader that ran
 * here left with the old Para ti (FIL-I65-6).
 */
export const GET = async (request: Request) => {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  const failed = (error: unknown) => ({ state: "error" as const, reason: error instanceof Error ? error.message.slice(0, 200) : "error" });
  const client = await nightAiClient();
  const adn = await runAdnReader(client).catch(failed);
  const adnAgreement = await runAdnAgreement(client).catch(failed);
  return NextResponse.json({ adn, adnAgreement, seconds: Math.round((Date.now() - startedAt) / 1000) });
};
