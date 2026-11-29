import { gustoAiClient } from "@/lib/gusto/ai-client";
import { runPortraitJob } from "@/lib/gusto/jobs-store";
import type { NightStep } from "@/lib/gusto/nightly";
import { pruneGusto } from "@/lib/gusto/prune";
import { runCandidateFillJob, runProposalJob } from "@/lib/para-ti/candidates-store";
import { runDealJob } from "@/lib/para-ti/deal-store";

/**
 * The steps of the «gusto» night (FIL-I64), in order. Each Claude step goes through the master
 * switch inside its job (off, paused or no key: it sends nothing); the TMDB fill and the prune
 * always run. `night` replays another night's seed window (local fills, catch-up).
 */
export const gustoNightSteps = (now: Date, night?: number): { steps: NightStep[]; aiAvailable: boolean } => ({
  aiAvailable: true,
  steps: [
    { name: "portraits", ai: true, run: () => runPortraitJob(gustoAiClient, now) },
    { name: "candidates", ai: false, run: () => runCandidateFillJob(now, undefined, night) },
    { name: "proposals", ai: true, run: () => runProposalJob(gustoAiClient, now) },
    { name: "deals", ai: true, run: () => runDealJob(gustoAiClient, now) },
    { name: "prune", ai: false, run: () => pruneGusto(now) },
  ],
});
