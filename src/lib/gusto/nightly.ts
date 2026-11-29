import type { JobSummary } from "@/lib/gusto/batch-job";

/**
 * The «gusto» night (FIL-I64-3…6), in order: collect finished Claude batches and send the next
 * (portraits, then proposals, then deals), fill candidates from TMDB, prune. Every step is skipped
 * once STEP_DEADLINE_MS has passed since the start: each one resumes on its own the next night.
 * With the master switch not «on» (or no AI client yet) only the TMDB fill and the prune run.
 */

export const STEP_DEADLINE_MS = 230_000;

export type NightStep = { name: string; run: () => Promise<unknown>; ai: boolean };

export type NightSummary = {
  steps: Array<{ name: string; result?: unknown; skipped?: "time" | "no-ai"; error?: string }>;
  seconds: number;
};

export const runNight = async (
  steps: readonly NightStep[],
  options: { aiAvailable: boolean; clock?: () => number; deadlineMs?: number },
): Promise<NightSummary> => {
  const clock = options.clock ?? Date.now;
  const started = clock();
  const deadline = started + (options.deadlineMs ?? STEP_DEADLINE_MS);
  const out: NightSummary["steps"] = [];
  for (const step of steps) {
    if (step.ai && !options.aiAvailable) {
      out.push({ name: step.name, skipped: "no-ai" });
      continue;
    }
    if (clock() >= deadline) {
      out.push({ name: step.name, skipped: "time" });
      continue;
    }
    try {
      out.push({ name: step.name, result: await step.run() });
    } catch (error) {
      out.push({ name: step.name, error: error instanceof Error ? error.message.slice(0, 200) : "error" });
    }
  }
  return { steps: out, seconds: Math.round((clock() - started) / 1000) };
};

/** Whether a job result says the switch was not on (for the summary line). */
export const gateClosed = (summary: JobSummary) => summary.state === "off" || summary.state === "no-key" || summary.state === "paused";
