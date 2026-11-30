import { gustoAiClient } from "@/lib/gusto/ai-client";
import { runPortraitJob } from "@/lib/gusto/jobs-store";
import { AI_LOOP_MS, runAiLoop, type NightStep } from "@/lib/gusto/nightly";
import { pruneGusto } from "@/lib/gusto/prune";
import { runCandidateFillJob, runProposalJob } from "@/lib/para-ti/candidates-store";
import { runDealJob } from "@/lib/para-ti/deal-store";

/** The fill ends here, counted from the start of the run, so the prune runs before Vercel's 300 s. */
export const FILL_END_MS = 265_000;

/**
 * The steps of the «gusto» night (FIL-I64), in order. Each Claude step goes through the master
 * switch inside its job (off, paused or no key: it sends nothing); the TMDB fill and the prune
 * always run. `night` replays another night's seed window (local fills, catch-up).
 *
 * FIL-60: the three Claude steps share one loop that waits for Claude (up to AI_LOOP_MS), so one
 * run can write a portrait and then its proposals and deals; the fill gets the time that is left.
 */
export const gustoNightSteps = (now: Date, night?: number): { steps: NightStep[]; aiAvailable: boolean } => {
  const started = Date.now();
  const sent = { portrait: new Set<string>(), proposals: new Set<string>(), deals: new Set<string>() };
  return {
    aiAvailable: true,
    steps: [
      {
        name: "claude",
        ai: true,
        run: () =>
          runAiLoop(
            [
              { name: "portraits", run: () => runPortraitJob(gustoAiClient, now, undefined, sent.portrait) },
              { name: "proposals", run: () => runProposalJob(gustoAiClient, now, sent.proposals) },
              { name: "deals", run: () => runDealJob(gustoAiClient, now, sent.deals) },
            ],
            { deadline: started + AI_LOOP_MS },
          ),
      },
      { name: "candidates", ai: false, run: () => runCandidateFillJob(now, undefined, night, started + FILL_END_MS) },
      { name: "prune", ai: false, run: () => pruneGusto(now) },
    ],
  };
};
