import type { NightStep } from "@/lib/gusto/nightly";
import { pruneGusto } from "@/lib/gusto/prune";
import { runCandidateFillJob } from "@/lib/para-ti/candidates-store";

/**
 * The steps of the «gusto» night (FIL-I64), in order. The Claude steps (portraits, proposals,
 * deals) are added with the master-switch client (FIL-55); until then only TMDB and the prune run.
 */
export const gustoNightSteps = (now: Date, night?: number): { steps: NightStep[]; aiAvailable: boolean } => ({
  aiAvailable: false,
  steps: [
    { name: "candidates", ai: false, run: () => runCandidateFillJob(now, undefined, night) },
    { name: "prune", ai: false, run: () => pruneGusto(now) },
  ],
});
