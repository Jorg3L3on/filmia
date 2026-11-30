import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EMPTY_JOB, runBatchJob, runKeyOf, type JobState, type JobSummary } from "./batch-job";
import { runAiLoop, runNight } from "./nightly";

/** FIL-60 · one run waits for Claude and keeps going, without the network or the database. */

const NOW = new Date("2026-11-29T23:00:00Z");

/** A fake clock: `sleep` moves it forward instead of waiting. */
const fakeTime = () => {
  let t = 0;
  return { clock: () => t, sleep: async (ms: number) => void (t += ms), advance: (ms: number) => void (t += ms), now: () => t };
};

/** A batch job over fake state; Claude «finishes» a batch `ready` ms after it was sent. */
const fakeJob = (options: {
  name: string;
  time: ReturnType<typeof fakeTime>;
  ready: number;
  due: () => string[];
  sentThisRun: Set<string>;
  onCollect?: (keys: string[]) => void;
}) => {
  const state: { value: JobState } = { value: { ...EMPTY_JOB } };
  const sentAt = new Map<string, number>();
  const sent: string[][] = [];
  const run = () =>
    runBatchJob<string, unknown>({
      name: options.name,
      now: NOW,
      gate: async () => ({ state: "on" }),
      readState: async () => state.value,
      writeState: async (next) => {
        state.value = next;
      },
      batchStatus: async (batchId) => (options.time.now() - (sentAt.get(batchId) ?? 0) >= options.ready ? "ended" : "processing"),
      batchResults: async () => Object.keys(state.value.ids).map((customId) => ({ customId, text: "{}" })),
      collect: async (answers) => {
        options.onCollect?.(answers.map((answer) => answer.key));
        return answers.length;
      },
      due: async () => options.due(),
      request: (key) => ({ key, params: {} }),
      submit: async (requests) => {
        const batchId = `${options.name}-${sent.length}`;
        sentAt.set(batchId, options.time.now());
        sent.push(requests.map((request) => state.value.ids[request.custom_id] ?? request.custom_id));
        return batchId;
      },
      countCalls: async () => {},
      pauseAi: async () => {},
      classify: () => null,
      sentThisRun: options.sentThisRun,
    });
  return { run, sent, state };
};

describe("one run waits for Claude (FIL-60)", () => {
  it("writes a portrait and then sends and saves its proposals in the same run", async () => {
    const time = fakeTime();
    const portraits = new Set<string>();
    const proposals: string[] = [];
    const portraitJob = fakeJob({
      name: "portrait",
      time,
      ready: 20_000,
      due: () => (portraits.has("ana") ? [] : ["ana"]),
      sentThisRun: new Set(),
      onCollect: (keys) => keys.forEach((key) => portraits.add(key)),
    });
    const proposalJob = fakeJob({
      name: "proposals",
      time,
      ready: 20_000,
      due: () => (portraits.has("ana") && !proposals.includes("ana|reir") ? ["ana|reir"] : []),
      sentThisRun: new Set(),
      onCollect: (keys) => proposals.push(...keys),
    });
    const summary = await runAiLoop(
      [
        { name: "portraits", run: portraitJob.run },
        { name: "proposals", run: proposalJob.run },
      ],
      { deadline: 150_000, clock: time.clock, sleep: time.sleep, intervalMs: 15_000 },
    );
    assert.equal(summary.stoppedBy, "done");
    assert.ok(portraits.has("ana"));
    assert.deepEqual(proposals, ["ana|reir"]);
    assert.equal(summary.jobs.portraits?.saved, 1);
    assert.equal(summary.jobs.proposals?.saved, 1);
    assert.ok(time.now() < 150_000, "stopped as soon as nothing was in flight");
  });

  it("stops at the deadline when Claude is slow; the next run picks it up", async () => {
    const time = fakeTime();
    const job = fakeJob({ name: "portrait", time, ready: 10 * 60_000, due: () => ["ana"], sentThisRun: new Set() });
    const summary = await runAiLoop([{ name: "portraits", run: job.run }], {
      deadline: 150_000,
      clock: time.clock,
      sleep: time.sleep,
      intervalMs: 15_000,
    });
    assert.equal(summary.stoppedBy, "time");
    assert.equal(summary.jobs.portraits?.last, "waiting");
    assert.ok(time.now() <= 150_000);
    assert.equal(job.sent.length, 1, "sent once, then only checked");
  });

  it("never sends the same person twice in one run, even when the answer did not stick", async () => {
    const time = fakeTime();
    // The portrait «fails validation»: collected but never saved, so it stays due.
    const job = fakeJob({ name: "portrait", time, ready: 15_000, due: () => ["ana"], sentThisRun: new Set() });
    const summary = await runAiLoop([{ name: "portraits", run: job.run }], {
      deadline: 150_000,
      clock: time.clock,
      sleep: time.sleep,
      intervalMs: 15_000,
    });
    assert.equal(job.sent.length, 1);
    assert.equal(summary.stoppedBy, "done");
  });

  it("stops after one round when the switch is off", async () => {
    const time = fakeTime();
    const off = async (): Promise<JobSummary> => ({ job: "x", state: "off", collected: 0, saved: 0, sent: 0 });
    const summary = await runAiLoop([{ name: "portraits", run: off }], { deadline: 150_000, clock: time.clock, sleep: time.sleep });
    assert.equal(summary.rounds, 1);
    assert.equal(summary.stoppedBy, "done");
  });

  it("a run key is the person, or person × antojo", () => {
    assert.equal(runKeyOf("usr1"), "usr1");
    assert.equal(runKeyOf("usr1|reir"), "usr1|reir");
    assert.equal(runKeyOf('usr1|reir|["c1","c2"]'), "usr1|reir");
  });

  it("the prune still runs after a long Claude loop and fill", async () => {
    const time = fakeTime();
    const ran: string[] = [];
    const summary = await runNight(
      [
        { name: "claude", ai: true, run: async () => (time.advance(150_000), ran.push("claude")) },
        { name: "candidates", ai: false, run: async () => (time.advance(115_000), ran.push("candidates")) },
        { name: "prune", ai: false, run: async () => ran.push("prune") },
      ],
      { aiAvailable: true, clock: time.clock },
    );
    assert.deepEqual(ran, ["claude", "candidates", "prune"]);
    assert.ok(!summary.steps.some((step) => step.skipped));
  });
});
