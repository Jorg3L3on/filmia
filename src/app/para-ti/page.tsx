import type { Metadata } from "next";
import { ParaTiRoom } from "@/components/para-ti/ParaTiRoom";
import { ParaTiPide } from "@/components/para-ti/pide/ParaTiPide";
import { readAiGate } from "@/lib/ai/store";
import { loadHoy } from "@/lib/pide/hoy";
import { loadPideSets } from "@/lib/pide/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";
/** Claude thinks for a while on a request (FIL-I66): room beyond the default. */
export const maxDuration = 120;

export const metadata: Metadata = { title: "Para ti" };

/**
 * Para ti (FIL-I66): the person asks and Claude proposes. «Para ti hoy» shows today's picks when
 * the person already opened Para ti today, without what they watched, saved or dismissed since;
 * the page asks Claude for them otherwise. An old `?antojo=` link lands here too.
 */
export default async function ParaTiPage() {
  const userId = await requireUserId();
  const gate = await readAiGate().catch(() => ({ state: "off" as const }));
  const sets = await loadPideSets(userId);
  const hoy = await loadHoy(userId, sets.excluded).catch(() => null);
  return (
    <ParaTiRoom>
      <ParaTiPide noPlatforms={sets.platforms.length === 0} aiOn={gate.state === "on"} hoy={hoy} />
    </ParaTiRoom>
  );
}
