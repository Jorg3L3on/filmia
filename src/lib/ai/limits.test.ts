import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildToneRequest } from "@/lib/tone/claude";
import { duePortraits } from "@/lib/gusto/due";
import { portraitParams } from "@/lib/gusto/portrait-request";
import {
  AI_JOBS,
  DEFAULT_AI_LIMITS,
  MAX_TOKENS_CEILING,
  PER_RUN_CEILING,
  activeSince,
  jobLimit,
  limitsFromForm,
  parseAiLimits,
} from "./limits";

const form = (values: Record<string, string>) => ({ get: (name: string) => values[name] ?? null });

describe("AI limits from /admin (FIL-56)", () => {
  it("defaults to today's numbers, with portraits raised to 16,000 tokens", () => {
    const limits = parseAiLimits(undefined);
    assert.deepEqual(limits, DEFAULT_AI_LIMITS);
    assert.equal(limits.limited, false);
    assert.deepEqual(limits.jobs.portraits, { maxTokens: 16000, perRun: 10 });
    assert.deepEqual(limits.jobs.proposals, { maxTokens: 6000, perRun: 25 });
    assert.deepEqual(limits.jobs.deals, { maxTokens: 16000, perRun: 40 });
    assert.deepEqual(limits.jobs.tone, { maxTokens: 300, perRun: 2000 });
  });

  it("keeps stored values, fills what is missing and clamps what is out of range", () => {
    const limits = parseAiLimits({
      limited: true,
      jobs: { portraits: { maxTokens: 999999, perRun: -4 }, deals: { maxTokens: "abc", perRun: 12.6 }, tone: { maxTokens: 50 } },
    });
    assert.deepEqual(limits.jobs.portraits, { maxTokens: MAX_TOKENS_CEILING, perRun: 0 });
    assert.deepEqual(limits.jobs.deals, { maxTokens: 16000, perRun: 13 });
    assert.deepEqual(limits.jobs.tone, { maxTokens: 100, perRun: 2000 });
    assert.deepEqual(limits.jobs.proposals, DEFAULT_AI_LIMITS.jobs.proposals);
    assert.equal(parseAiLimits("garbage").limited, false);
  });

  it("with the limits off, every job gets the ceilings", () => {
    const off = parseAiLimits({ limited: false });
    for (const job of AI_JOBS) assert.deepEqual(jobLimit(off, job), { maxTokens: MAX_TOKENS_CEILING, perRun: PER_RUN_CEILING });
    assert.deepEqual(jobLimit({ ...DEFAULT_AI_LIMITS, limited: true }, "portraits"), { maxTokens: 16000, perRun: 10 });
  });

  it("reads the /admin form; an unchecked switch turns the limits off and a missing field keeps its value", () => {
    const saved = limitsFromForm(form({ limited: "on", "portraits.maxTokens": "20000", "portraits.perRun": "3" }), DEFAULT_AI_LIMITS);
    assert.equal(saved.limited, true);
    assert.deepEqual(saved.jobs.portraits, { maxTokens: 20000, perRun: 3 });
    assert.deepEqual(saved.jobs.deals, DEFAULT_AI_LIMITS.jobs.deals);
    // Disabled inputs are not sent: switching the limits off keeps the numbers for later.
    const off = limitsFromForm(form({}), saved);
    assert.equal(off.limited, false);
    assert.deepEqual(off.jobs.portraits, { maxTokens: 20000, perRun: 3 });
  });

  it("the jobs send the admin's token budget", () => {
    const input = { titles: [], lists: [], reviews: [], languages: [] } as unknown as Parameters<typeof portraitParams>[0];
    assert.equal(portraitParams(input).max_tokens, 16000);
    assert.equal(portraitParams(input, 32000).max_tokens, 32000);
    const title = { catalogId: "c1", kind: "MOVIE" as const, name: "X", originalName: null, year: 2020, overview: null, genres: [], keywords: [] };
    assert.equal(buildToneRequest(title).params.max_tokens, 300);
    assert.equal(buildToneRequest(title, 1000).params.max_tokens, 1000);
  });
});

describe("who is analyzed (FIL-58)", () => {
  it("defaults to everyone: no title minimum, no activity window", () => {
    const audience = parseAiLimits(undefined).audience;
    assert.deepEqual(audience, { portraitMinTitles: 0, activeDays: 0 });
    assert.equal(activeSince(audience, new Date("2026-11-29T00:00:00Z")), null);
  });

  it("clamps stored values and turns days into a cutoff", () => {
    const audience = parseAiLimits({ audience: { portraitMinTitles: -3, activeDays: "14" } }).audience;
    assert.deepEqual(audience, { portraitMinTitles: 0, activeDays: 14 });
    assert.equal(activeSince(audience, new Date("2026-11-29T00:00:00Z"))?.toISOString(), "2026-11-15T00:00:00.000Z");
  });

  it("reads the form, keeping current values for missing fields", () => {
    const saved = limitsFromForm(form({ limited: "on", "audience.portraitMinTitles": "5" }), DEFAULT_AI_LIMITS);
    assert.deepEqual(saved.audience, { portraitMinTitles: 5, activeDays: 0 });
  });

  it("a portrait still needs one title; the minimum decides above that", () => {
    const person = (titles: number) => ({ userId: `u${titles}`, titles, signals: titles, lastActiveAt: null, aiPortrait: false, signalsAtPortrait: 0 });
    const people = [person(0), person(1), person(5), person(25)];
    assert.deepEqual(duePortraits(people, 10, 0).map((p) => p.titles).sort((a, b) => a - b), [1, 5, 25]);
    assert.deepEqual(duePortraits(people, 10, 5).map((p) => p.titles).sort((a, b) => a - b), [5, 25]);
    assert.deepEqual(duePortraits(people).map((p) => p.titles), [25]);
  });
});
