import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import { classifyAnthropicError } from "@/lib/ai/store";
import type { AiGate } from "@/lib/ai/switch";
import { DEFAULT_AI_SETTING, resolveReaderSetting, runAiReaderStep, type AiReaderDeps, type AiReaderSetting } from "./ai-reader";
import { TONE_MODEL, TONE_SCHEMA, buildToneRequest, parseToneAnswer, type ToneTitle } from "./claude";

const succession: ToneTitle = {
  catalogId: "cat_succession",
  kind: "SERIES",
  name: "Succession",
  originalName: null,
  year: 2018,
  overview: "The Roy family controls one of the biggest media conglomerates in the world.",
  genres: ["Drama", "Comedia"],
  keywords: ["media tycoon", "dysfunctional family"],
};

describe("Tone reader AI request (FIL-I62-2)", () => {
  it("asks Claude Haiku 5.5 about one title, keyed by its catalog id, with the tone schema", () => {
    const request = buildToneRequest(succession);
    assert.equal(request.custom_id, "cat_succession");
    assert.equal(request.params.model, TONE_MODEL);
    assert.equal(TONE_MODEL, "claude-haiku-5-5");
    assert.deepEqual(request.params.output_config?.format, { type: "json_schema", schema: { ...TONE_SCHEMA } });
    const content = request.params.messages[0]!.content as string;
    assert.match(content, /TV series: Succession, 2018/);
    assert.match(content, /Genres \(in TMDB order\): Drama, Comedia/);
    assert.match(content, /media conglomerates/);
  });

  it("reads a valid answer, clamps ranges, and rejects broken ones", () => {
    const tone = parseToneAnswer(JSON.stringify({ laugh: 12, cry: 30, fear: 5, adrenaline: 20, think: 140, laughKind: "none" }));
    assert.deepEqual(tone, { laugh: 12, cry: 30, fear: 5, adrenaline: 20, think: 100, laughKind: null, source: "ai" });
    assert.equal(parseToneAnswer("not json"), null);
    assert.equal(parseToneAnswer(JSON.stringify({ laugh: 50 })), null);
  });
});

const fakeDeps = (setting: AiReaderSetting, overrides: Partial<AiReaderDeps> = {}) => {
  const state = { setting, paused: null as string | null, saved: [] as { catalogId: string; laugh: number }[], submitted: 0 };
  const deps: AiReaderDeps = {
    now: new Date("2026-11-29T15:30:00Z"),
    gate: async (): Promise<AiGate> => ({ state: "on" }),
    pauseAi: async (reason) => {
      state.paused = reason;
    },
    readSetting: async () => state.setting,
    writeSetting: async (next) => {
      state.setting = next;
    },
    batchStatus: async () => "ended",
    batchResults: async () => [
      { catalogId: "a", ok: true, tone: parseToneAnswer(JSON.stringify({ laugh: 90, cry: 5, fear: 0, adrenaline: 10, think: 10, laughKind: "absurda" })) },
      { catalogId: "b", ok: false },
      { catalogId: "c", ok: true, tone: null },
    ],
    submitBatch: async (titles) => {
      state.submitted += titles.length;
      return "batch_2";
    },
    toRead: async (limit) => [succession].slice(0, limit),
    saveTones: async (rows) => {
      state.saved.push(...rows.map((row) => ({ catalogId: row.catalogId, laugh: row.tone.laugh })));
    },
    countCalls: async () => {},
    classify: classifyAnthropicError,
    ...overrides,
  };
  return { deps, state };
};

describe("Tone reader nightly AI step (FIL-I62-2)", () => {
  it("sends nothing while the master AI switch is off, paused or without a key", async () => {
    for (const gate of [{ state: "off" }, { state: "paused", reason: "Anthropic 400: credit balance too low" }, { state: "no-key" }] as const) {
      const { deps, state } = fakeDeps({ ...DEFAULT_AI_SETTING, batchId: "batch_1" }, { gate: async () => gate });
      const summary = await runAiReaderStep(deps);
      assert.equal(summary.state, gate.state);
      assert.equal(state.submitted, 0);
      assert.deepEqual(state.saved, []);
    }
  });

  it("finds its batch in the row the old switch shared with it", () => {
    const legacy = { enabled: true, pausedReason: null, batchId: "batch_1", submittedAt: "2026-11-29T15:30:00Z", lastCollectedAt: null };
    assert.deepEqual(resolveReaderSetting(undefined, legacy), { batchId: "batch_1", submittedAt: "2026-11-29T15:30:00Z", lastCollectedAt: null });
    assert.deepEqual(resolveReaderSetting({ batchId: null, submittedAt: null, lastCollectedAt: "x" }, legacy).batchId, null);
  });

  it("collects last night's batch (only usable answers, keyed by title) and sends the next", async () => {
    const { deps, state } = fakeDeps({ ...DEFAULT_AI_SETTING, batchId: "batch_1" });
    const summary = await runAiReaderStep(deps);
    assert.deepEqual(state.saved, [{ catalogId: "a", laugh: 90 }]);
    assert.equal(summary.collected, 3);
    assert.equal(summary.state, "sent");
    assert.equal(state.setting.batchId, "batch_2");
    assert.equal(state.submitted, 1);
  });

  it("waits while last night's batch is still processing", async () => {
    const { deps, state } = fakeDeps({ ...DEFAULT_AI_SETTING, batchId: "batch_1" }, { batchStatus: async () => "processing" });
    assert.equal((await runAiReaderStep(deps)).state, "waiting");
    assert.equal(state.submitted, 0);
  });

  it("pauses all AI on a billing or auth error and keeps the reason; a rate limit only waits", async () => {
    const billing = new Anthropic.BadRequestError(400, { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low" } }, "Your credit balance is too low", new Headers());
    const { deps, state } = fakeDeps(DEFAULT_AI_SETTING, { submitBatch: async () => { throw billing; } });
    const summary = await runAiReaderStep(deps);
    assert.equal(summary.state, "paused");
    assert.match(state.paused ?? "", /Anthropic 400/);
    const limited = new Anthropic.RateLimitError(429, { type: "error", error: { type: "rate_limit_error", message: "slow down" } }, "slow down", new Headers());
    const second = fakeDeps(DEFAULT_AI_SETTING, { submitBatch: async () => { throw limited; } });
    assert.equal((await runAiReaderStep(second.deps)).state, "error");
    assert.equal(second.state.paused, null);
  });
});
