import type { AiClient } from "@/lib/gusto/jobs-store";
import { runPortraitJob } from "@/lib/gusto/jobs-store";
import { AI_LOOP_MS, runAiLoop, type NightStep } from "@/lib/gusto/nightly";
import { pruneGusto } from "@/lib/gusto/prune";

/**
 * The steps of the «gusto» night (FIL-I64), in order: the «Tu gusto» portraits through the master
 * switch (off, paused or no key: nothing is sent), then the prune. FIL-I65-6 removed the old Para
 * ti's candidate fill, proposals and deals: the new Para ti reads the whole catalog (ADN, in the
 * para-ti cron) and ranks in the browser. `night` is kept for the route's replay parameter.
 */
export const gustoNightSteps = (now: Date, night: number | undefined, client: AiClient): { steps: NightStep[]; aiAvailable: boolean } => {
  void night;
  const started = Date.now();
  const sent = { portrait: new Set<string>() };
  return {
    aiAvailable: true,
    steps: [
      {
        name: "claude",
        ai: true,
        run: () =>
          runAiLoop(
            [
              { name: "portraits", run: () => runPortraitJob(client, now, undefined, sent.portrait) },
            ],
            { deadline: started + AI_LOOP_MS },
          ),
      },
      { name: "prune", ai: false, run: () => pruneGusto(now) },
    ],
  };
};
