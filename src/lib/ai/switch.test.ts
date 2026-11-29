import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_AI_SWITCH, aiGate, flipAiSwitch, resolveAiSwitch } from "./switch";

describe("master AI switch (FIL-55)", () => {
  it("is off until a row says otherwise, and the new row wins over the old feature row", () => {
    assert.deepEqual(resolveAiSwitch(undefined, undefined), DEFAULT_AI_SWITCH);
    assert.deepEqual(resolveAiSwitch({ enabled: false, pausedReason: null }, { enabled: true }), { enabled: false, pausedReason: null });
  });

  it("keeps production's state from the row the old switch wrote", () => {
    const legacy = { enabled: true, pausedReason: "Anthropic 401: bad key", batchId: "batch_1", submittedAt: null, lastCollectedAt: null };
    assert.deepEqual(resolveAiSwitch(undefined, legacy), { enabled: true, pausedReason: "Anthropic 401: bad key" });
    assert.deepEqual(resolveAiSwitch(undefined, { enabled: true, pausedReason: null }), { enabled: true, pausedReason: null });
  });

  it("opens the gate only when on, not paused and with a key", () => {
    assert.deepEqual(aiGate({ enabled: false, pausedReason: "x" }, true), { state: "off" });
    assert.deepEqual(aiGate({ enabled: true, pausedReason: "x" }, true), { state: "paused", reason: "x" });
    assert.deepEqual(aiGate({ enabled: true, pausedReason: null }, false), { state: "no-key" });
    assert.deepEqual(aiGate({ enabled: true, pausedReason: null }, true), { state: "on" });
  });

  it("clears a pause when turned on, and keeps its reason when turned off", () => {
    assert.deepEqual(flipAiSwitch({ enabled: true, pausedReason: "x" }, true), { enabled: true, pausedReason: null });
    assert.deepEqual(flipAiSwitch({ enabled: true, pausedReason: "x" }, false), { enabled: false, pausedReason: "x" });
  });
});
