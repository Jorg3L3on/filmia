import type { JobSummary } from "@/lib/gusto/batch-job";

/**
 * The «gusto» night (FIL-I64-3…6), in order: collect finished Claude batches and send the next
 * (portraits, then proposals, then deals), fill candidates from TMDB, prune. Every step is skipped
 * once STEP_DEADLINE_MS has passed since the start: each one resumes on its own the next night.
 * With the master switch not «on» (or no AI client yet) only the TMDB fill and the prune run.
 */

/** Steps that start after this are skipped (FIL-60: the Claude loop takes up to 150 s, the fill the rest). */
export const STEP_DEADLINE_MS = 280_000;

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

/** One Claude job inside the waiting loop (FIL-60). */
export type AiLoopJob = { name: string; run: () => Promise<JobSummary> };

export type AiLoopSummary = {
  rounds: number;
  /** Totals per job over every round. */
  jobs: Record<string, { collected: number; saved: number; sent: number; last: JobSummary["state"]; reason?: string }>;
  stoppedBy: "done" | "time";
};

/** States that leave nothing in flight: the loop may stop once every job is in one of them. */
const SETTLED: ReadonlySet<JobSummary["state"]> = new Set(["idle", "off", "no-key", "paused", "error"]);

/** How long one run waits for Claude, and how often it looks (FIL-60). */
export const AI_LOOP_MS = 150_000;
export const AI_LOOP_INTERVAL_MS = 15_000;

/**
 * The Claude steps of one run, repeated until nothing is in flight or `deadline` (FIL-60). Each
 * round runs every job in order: it saves what Claude finished and sends what that makes due, so a
 * portrait saved in round 2 has its proposals and deals sent in round 2 and saved a round or two
 * later, all in one press of Run. Jobs keep their own «sent this run» set, so nothing is sent twice.
 */
export const runAiLoop = async (
  jobs: readonly AiLoopJob[],
  options: { deadline: number; clock?: () => number; sleep?: (ms: number) => Promise<void>; intervalMs?: number },
): Promise<AiLoopSummary> => {
  const clock = options.clock ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const interval = options.intervalMs ?? AI_LOOP_INTERVAL_MS;
  const summary: AiLoopSummary = { rounds: 0, jobs: {}, stoppedBy: "time" };
  for (;;) {
    summary.rounds += 1;
    let settled = true;
    for (const job of jobs) {
      let result: JobSummary;
      try {
        result = await job.run();
      } catch (error) {
        result = { job: job.name, state: "error", collected: 0, saved: 0, sent: 0, reason: error instanceof Error ? error.message.slice(0, 200) : "error" };
      }
      const total = (summary.jobs[job.name] ??= { collected: 0, saved: 0, sent: 0, last: result.state });
      total.collected += result.collected;
      total.saved += result.saved;
      total.sent += result.sent;
      total.last = result.state;
      if (result.reason) total.reason = result.reason;
      if (!SETTLED.has(result.state)) settled = false;
    }
    if (settled) {
      summary.stoppedBy = "done";
      return summary;
    }
    if (clock() + interval >= options.deadline) return summary;
    await sleep(interval);
  }
};
