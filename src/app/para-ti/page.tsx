import type { Metadata } from "next";
import { ParaTiRoom } from "@/components/para-ti/ParaTiRoom";
import { ParaTiPide } from "@/components/para-ti/pide/ParaTiPide";
import { ParaTiSesion } from "@/components/para-ti/sesion/ParaTiSesion";
import { readAiGate } from "@/lib/ai/store";
import { loadHoy } from "@/lib/pide/hoy";
import { loadPideSets, usesPide } from "@/lib/pide/store";
import { loadSessionCandidates } from "@/lib/sesion/candidates";
import { stepsForAntojo } from "@/lib/sesion/antojo-steps";
import { packCandidates } from "@/lib/sesion/payload";
import { getLiveSessionUser, requireUserId } from "@/lib/session";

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
    // «Para ti hoy»: today's picks when the person already opened Para ti today, without what they
    // watched, saved or dismissed since; the page asks Claude for them otherwise.
    const sets = await loadPideSets(userId);
    const hoy = await loadHoy(userId, sets.excluded).catch(() => null);
    return (
      <ParaTiRoom>
        <ParaTiPide noPlatforms={sets.platforms.length === 0} aiOn={gate.state === "on"} hoy={hoy} />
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
