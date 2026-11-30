import type { Metadata } from "next";
import { ParaTiRoom } from "@/components/para-ti/ParaTiRoom";
import { ParaTiSesion } from "@/components/para-ti/sesion/ParaTiSesion";
import { readAiGate } from "@/lib/ai/store";
import { loadSessionCandidates } from "@/lib/sesion/candidates";
import { stepsForAntojo } from "@/lib/sesion/antojo-steps";
import { packCandidates } from "@/lib/sesion/payload";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Para ti" };

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * Para ti (FIL-I65-5): a session that opens on three bets and the first question. The person's
 * candidates come from the whole catalog, ranked by La lectura; every answer reorders them in the
 * browser. An old `?antojo=` link opens with that mood applied as the first answers.
 */
export default async function ParaTiPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const userId = await requireUserId();
  const params = await searchParams;
  const [payload, gate] = await Promise.all([loadSessionCandidates(userId), readAiGate().catch(() => ({ state: "off" as const }))]);
  return (
    <ParaTiRoom antojo={null}>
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
