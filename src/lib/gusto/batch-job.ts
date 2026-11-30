/**
 * One nightly step of a Claude batch job for «Tu gusto» (FIL-I64-3/-4/-5), free of the network and
 * the database so its rules are tested: the portrait, the candidate proposals and the deal each run
 * through it. Through the master AI switch: with the gate not «on» nothing is sent (and nothing is
 * collected either: a batch sent before the switch went off is collected on the next «on» night).
 * A billing or auth refusal pauses the switch for everyone (`pauseAi`).
 *
 * `custom_id`s are opaque (`<job>-<n>`); the map back to people lives in the job's own state, so no
 * user id ever travels in a request.
 */

/** The master switch's answer, as `@/lib/ai/switch` gives it (FIL-55). */
export type GateState = { state: "on" } | { state: "off" } | { state: "paused"; reason: string } | { state: "no-key" };

export type JobState = {
  batchId: string | null;
  submittedAt: string | null;
  /** custom_id → what it stands for (a user id, or `userId|antojo`). Never sent to Claude. */
  ids: Record<string, string>;
  lastCollectedAt: string | null;
  lastSentAt: string | null;
  lastSent: number;
  lastSaved: number;
};

export const EMPTY_JOB: JobState = {
  batchId: null,
  submittedAt: null,
  ids: {},
  lastCollectedAt: null,
  lastSentAt: null,
  lastSent: 0,
  lastSaved: 0,
};

export const parseJobState = (raw: unknown): JobState => {
  if (!raw || typeof raw !== "object") return EMPTY_JOB;
  const record = raw as Partial<JobState>;
  return {
    batchId: typeof record.batchId === "string" ? record.batchId : null,
    submittedAt: typeof record.submittedAt === "string" ? record.submittedAt : null,
    ids: record.ids && typeof record.ids === "object" ? (record.ids as Record<string, string>) : {},
    lastCollectedAt: typeof record.lastCollectedAt === "string" ? record.lastCollectedAt : null,
    lastSentAt: typeof record.lastSentAt === "string" ? record.lastSentAt : null,
    lastSent: typeof record.lastSent === "number" ? record.lastSent : 0,
    lastSaved: typeof record.lastSaved === "number" ? record.lastSaved : 0,
  };
};

/** A batch result: the text Claude answered, or null when the request failed or was refused. */
export type BatchAnswer = { customId: string; text: string | null };

export type BatchRequest<P = unknown> = { custom_id: string; params: P };

export type JobDeps<Item, P = unknown> = {
  name: string;
  now: Date;
  gate: () => Promise<GateState>;
  readState: () => Promise<JobState>;
  writeState: (state: JobState) => Promise<void>;
  batchStatus: (batchId: string) => Promise<"ended" | "processing">;
  batchResults: (batchId: string) => Promise<readonly BatchAnswer[]>;
  /** Store what came back; returns how many were stored. `key` is what the custom_id stood for. */
  collect: (answers: ReadonlyArray<{ key: string; text: string | null }>) => Promise<number>;
  /** What is due now, already capped. */
  due: () => Promise<readonly Item[]>;
  /** The key an item stands for (kept in state) and its request params. */
  request: (item: Item) => { key: string; params: P };
  submit: (requests: readonly BatchRequest<P>[]) => Promise<string>;
  countCalls: (requests: number) => Promise<void>;
  pauseAi: (reason: string) => Promise<void>;
  /** An SDK error that only Jorge can fix (key, billing) → stop; anything else → retry tomorrow. */
  classify: (error: unknown) => { stop: true; reason: string } | null;
  /**
   * Keys already sent in this run (FIL-60): a run that loops over the jobs never sends the same
   * person (or person × antojo) twice, so an answer that fails is retried another night, not in a
   * loop. Filled with what this call sends.
   */
  sentThisRun?: Set<string>;
};

/** The part of a request key that names who it is for: `userId` or `userId|antojo`. */
export const runKeyOf = (key: string) => key.split("|").slice(0, 2).join("|");

export type JobSummary = {
  job: string;
  state: "off" | "paused" | "no-key" | "waiting" | "idle" | "sent" | "error";
  collected: number;
  saved: number;
  sent: number;
  reason?: string;
};

export const runBatchJob = async <Item, P>(deps: JobDeps<Item, P>): Promise<JobSummary> => {
  const summary: JobSummary = { job: deps.name, state: "idle", collected: 0, saved: 0, sent: 0 };
  const gate = await deps.gate();
  if (gate.state === "off") return { ...summary, state: "off" };
  if (gate.state === "no-key") return { ...summary, state: "no-key" };
  if (gate.state === "paused") return { ...summary, state: "paused", reason: gate.reason };

  let state = await deps.readState();
  try {
    if (state.batchId) {
      if ((await deps.batchStatus(state.batchId)) !== "ended") return { ...summary, state: "waiting" };
      const answers = await deps.batchResults(state.batchId);
      summary.collected = answers.length;
      const keyed = answers.flatMap((answer) => {
        const key = state.ids[answer.customId];
        return key ? [{ key, text: answer.text }] : [];
      });
      summary.saved = keyed.length > 0 ? await deps.collect(keyed) : 0;
      state = { ...state, batchId: null, submittedAt: null, ids: {}, lastCollectedAt: deps.now.toISOString(), lastSaved: summary.saved };
      await deps.writeState(state);
    }

    const shaped = (await deps.due())
      .map((item) => deps.request(item))
      .filter((request) => !deps.sentThisRun?.has(runKeyOf(request.key)));
    if (shaped.length === 0) return summary;
    const ids: Record<string, string> = {};
    const requests = shaped.map(({ key, params }, index) => {
      const customId = `${deps.name}-${index}`;
      ids[customId] = key;
      return { custom_id: customId, params };
    });
    const batchId = await deps.submit(requests);
    for (const key of Object.values(ids)) deps.sentThisRun?.add(runKeyOf(key));
    await deps.countCalls(requests.length);
    state = {
      ...state,
      batchId,
      ids,
      submittedAt: deps.now.toISOString(),
      lastSentAt: deps.now.toISOString(),
      lastSent: requests.length,
    };
    await deps.writeState(state);
    return { ...summary, state: "sent", sent: requests.length };
  } catch (error) {
    const stop = deps.classify(error);
    if (stop) {
      await deps.pauseAi(stop.reason);
      return { ...summary, state: "paused", reason: stop.reason };
    }
    return { ...summary, state: "error", reason: error instanceof Error ? error.message.slice(0, 200) : "error" };
  }
};
