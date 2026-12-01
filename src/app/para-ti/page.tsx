import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { ParaTiRoom } from "@/components/para-ti/ParaTiRoom";
import { ParaTiPide } from "@/components/para-ti/pide/ParaTiPide";
import { ParaTiSesion } from "@/components/para-ti/sesion/ParaTiSesion";
import { readAiGate } from "@/lib/ai/store";
import { usesPide } from "@/lib/pide/store";
import { loadSessionCandidates } from "@/lib/sesion/candidates";
import { stepsForAntojo } from "@/lib/sesion/antojo-steps";
import { packCandidates } from "@/lib/sesion/payload";
import { getLiveSessionUser, requireUserId } from "@/lib/session";
import { parseStoredStreamingPlatforms } from "@/lib/streaming-platforms";

export const dynamic = "force-dynamic";
/** Claude thinks for a while on a request (FIL-I66): room beyond the default. */
export const maxDuration = 120;

export const metadata: Metadata = { title: "Para ti" };

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * Para ti. FIL-I66: the person asks and Claude proposes, for admins first and for everyone once
 * /admin says so. Everyone else keeps the FIL-I65 session (three bets, questions, the shelf)
 * until then; an old `?antojo=` link opens it with that mood applied.
 */
export default async function ParaTiPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const userId = await requireUserId();
  const [user, gate] = await Promise.all([getLiveSessionUser(), readAiGate().catch(() => ({ state: "off" as const }))]);
  if (await usesPide(user)) {
    const row = await db.query.users.findFirst({ where: eq(users.id, userId), columns: { streamingPlatforms: true } });
    return (
      <ParaTiRoom>
        <ParaTiPide noPlatforms={parseStoredStreamingPlatforms(row?.streamingPlatforms).length === 0} aiOn={gate.state === "on"} />
      </ParaTiRoom>
    );
  }
  const params = await searchParams;
  const payload = await loadSessionCandidates(userId);
  return (
    <ParaTiRoom>
      <ParaTiSesion
        packed={packCandidates(payload.candidates)}
        cold={payload.cold}
        noPlatforms={payload.noPlatforms}
        aiOn={gate.state === "on"}
        startSteps={stepsForAntojo([params.antojo].flat()[0])}
      />
    </ParaTiRoom>
  );
}
