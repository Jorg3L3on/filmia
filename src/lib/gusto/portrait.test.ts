import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EMPTY_JOB, runBatchJob, type GateState, type JobDeps, type JobState } from "./batch-job";
import { duePortraits, PORTRAIT_MAX_PEOPLE_PER_RUN } from "./due";
import { readPortraitAnswer } from "./portrait";
import { buildPortraitInput, portraitParams, signalOf, type PortraitSourceRow } from "./portrait-request";

/** FIL-I64-3 · the portrait, without the network or the database. */

const NOW = new Date("2026-11-29T16:00:00Z");

const row = (extra: Partial<PortraitSourceRow> = {}): PortraitSourceRow => ({
  name: "Una película",
  originalName: null,
  year: 2001,
  kind: "MOVIE",
  genres: ["Comedia (35)"],
  director: "Alguien",
  rating: null,
  impliedRating: null,
  watched: true,
  saved: false,
  dropped: false,
  dismissed: false,
  review: null,
  touchedAt: 0,
  ...extra,
});

const answer = (anchors: string[][]) => ({
  veins: anchors.map((names, index) => ({
    id: `vena-${index}`,
    name: `Veta ${index}`,
    description: "Una descripción.",
    anchors: names,
    features: { genres: [35], directors: [], decades: [1990], tone: "laugh" },
  })),
  moods: Object.fromEntries(
    ["reir", "llorar", "miedo", "adrenalina", "pensar"].map((mood) => [mood, { reading: "Algo.", prefer: ["genre:35", "bogus"], avoid: ["anim"] }]),
  ),
  never: [
    { type: "lang", value: "ko", evidence: "Nunca coreano." },
    { type: "lang", value: "klingon", evidence: "Inventado." },
  ],
  explore: [{ name: "Terror", evidence: "Guardas mucho.", features: { genres: [27] } }],
});

describe("portrait input (FIL-I64-3)", () => {
  it("marks game answers as games, never as stars", () => {
    assert.equal(signalOf(row({ impliedRating: 8 })), "game:liked");
    assert.equal(signalOf(row({ impliedRating: 10 })), "game:loved");
    assert.equal(signalOf(row({ impliedRating: 4 })), "game:meh");
    assert.equal(signalOf(row({ rating: 9 })), "stars:9");
    assert.equal(signalOf(row({ watched: false, saved: true })), "saved");
    assert.equal(signalOf(row({ dropped: true })), "dropped");
  });

  it("puts rated and saved first and sends the whole library (FIL-59)", () => {
    const rows = [row({ name: "sin nota", touchedAt: 9 }), row({ name: "con nota", rating: 8 }), ...Array.from({ length: 900 }, () => row())];
    const input = buildPortraitInput({ rows, lists: [], platforms: ["NETFLIX"], neverList: [] });
    assert.equal(input.titles[0]?.name, "con nota");
    assert.equal(input.titles.length, 902);
  });

  it("never carries a user id, an email or a name in the request", async () => {
    const userId = "usr_7f3a9c-secreto";
    const email = "ana@ejemplo.com";
    const input = buildPortraitInput({
      rows: [row({ rating: 9, review: "Me encantó." })],
      lists: [{ name: "Para llorar", titles: ["Una película"] }],
      platforms: ["NETFLIX"],
      neverList: [],
    });
    const sent: unknown[] = [];
    const state: { value: JobState } = { value: EMPTY_JOB };
    await runBatchJob<string, ReturnType<typeof portraitParams>>({
      ...fakeBase(state, { state: "on" }),
      due: async () => [userId],
      request: (id) => ({ key: id, params: portraitParams(input) }),
      submit: async (requests) => {
        sent.push(...requests);
        return "batch-1";
      },
    });
    const body = JSON.stringify(sent);
    assert.ok(sent.length === 1);
    for (const secret of [userId, email, "Ana"]) assert.ok(!body.includes(secret), `no ${secret} in the request`);
    assert.equal(state.value.ids["portrait-0"], userId, "the map back to the person stays on our side");
  });
});

describe("reading Claude's portrait (FIL-I64-3)", () => {
  const context = { libraryNames: ["Airplane!", "Superbad", "Hot Fuzz", "Clue"], corrections: [], neverList: [] };

  it("drops anchors not in the library and invalid never entries; keeps valid hints only", () => {
    const read = readPortraitAnswer(
      answer([
        ["Airplane!", "superbad", "Película inventada"],
        ["Hot Fuzz", "Clue"],
        ["Clue", "Superbad"],
      ]),
      context,
    );
    assert.ok(read.ok);
    assert.deepEqual(read.portrait.veins[0]?.anchors, ["Airplane!", "Superbad"]);
    assert.equal(read.dropped.anchors, 1);
    assert.deepEqual(read.portrait.never.map((entry) => entry.value), ["ko"]);
    assert.deepEqual(read.portrait.moods.reir?.prefer, ["genre:35"]);
  });

  it("an invalid answer (too few veins, garbage) is not ok, so the stored portrait stays", () => {
    assert.equal(readPortraitAnswer(null, context).ok, false);
    assert.equal(readPortraitAnswer({ veins: [] }, context).ok, false);
    assert.equal(readPortraitAnswer(answer([["Nada", "Inventado"]]), context).ok, false);
  });

  it("a short library may get a portrait from one vein anchored to one title (FIL-58)", () => {
    const one = { libraryNames: ["Airplane!"], corrections: [], neverList: [] };
    const read = readPortraitAnswer(answer([["Airplane!"]]), one);
    assert.ok(read.ok);
    assert.deepEqual(read.portrait.veins[0]?.anchors, ["Airplane!"]);
    assert.equal(readPortraitAnswer(answer([["Inventada"]]), one).ok, false);
    // A big library still needs three veins with two anchors each.
    const big = { libraryNames: Array.from({ length: 12 }, (_, i) => `T${i}`), corrections: [], neverList: [] };
    assert.equal(readPortraitAnswer(answer([["T1", "T2"], ["T3", "T4"]]), big).ok, false);
    assert.ok(readPortraitAnswer(answer([["T1", "T2"], ["T3", "T4"], ["T5", "T6"]]), big).ok);
    assert.equal(readPortraitAnswer(answer([["T1"], ["T3"], ["T5"]]), big).ok, false);
  });

  it("leaves out a line the person corrected and a never value they rejected", () => {
    const read = readPortraitAnswer(answer([["Airplane!", "Superbad"], ["Hot Fuzz", "Clue"], ["Clue", "Superbad"]]), {
      ...context,
      corrections: [{ section: "tuyo", key: "vena:vena-0", at: NOW.toISOString() }],
      neverList: [{ type: "lang", value: "ko", source: "person", state: "rejected", at: NOW.toISOString() }],
    });
    assert.ok(read.ok);
    assert.ok(!read.portrait.veins.some((vein) => vein.id === "vena-0"));
    assert.equal(read.portrait.never.length, 0);
  });
});

const fakeBase = (state: { value: JobState }, gate: GateState, extra: Partial<JobDeps<string>> = {}) => ({
  name: "portrait",
  now: NOW,
  gate: async () => gate,
  readState: async () => state.value,
  writeState: async (next: JobState) => {
    state.value = next;
  },
  batchStatus: async () => "ended" as const,
  batchResults: async () => [],
  collect: async () => 0,
  countCalls: async () => {},
  pauseAi: async () => {},
  classify: () => null,
  ...extra,
});

describe("the nightly job through the master switch (FIL-I64-3)", () => {
  for (const gate of [{ state: "off" }, { state: "no-key" }, { state: "paused", reason: "billing" }] as GateState[]) {
    it(`sends and builds nothing with the switch ${gate.state}`, async () => {
      const state = { value: { ...EMPTY_JOB, batchId: "old" } };
      let built = 0;
      let duesAsked = 0;
      const summary = await runBatchJob<string, unknown>({
        ...fakeBase(state, gate),
        due: async () => {
          duesAsked += 1;
          return ["u1"];
        },
        request: (id) => {
          built += 1;
          return { key: id, params: {} };
        },
        submit: async () => {
          throw new Error("must not send");
        },
      });
      assert.equal(summary.state, gate.state);
      assert.equal(built + duesAsked, 0);
      assert.equal(state.value.batchId, "old", "a pending batch waits for the next «on» night");
    });
  }

  it("collects last night's batch by opaque id, then sends who is due", async () => {
    const state = { value: { ...EMPTY_JOB, batchId: "b0", ids: { "portrait-0": "u-ana" } } };
    const collected: string[] = [];
    const summary = await runBatchJob<string, unknown>({
      ...fakeBase(state, { state: "on" }),
      batchResults: async () => [
        { customId: "portrait-0", text: "{}" },
        { customId: "portrait-9", text: "{}" },
      ],
      collect: async (answers) => {
        collected.push(...answers.map((item) => item.key));
        return answers.length;
      },
      due: async () => ["u-beto"],
      request: (id) => ({ key: id, params: {} }),
      submit: async () => "b1",
    });
    assert.deepEqual(collected, ["u-ana"], "an unknown custom_id is ignored");
    assert.equal(summary.state, "sent");
    assert.deepEqual(state.value.ids, { "portrait-0": "u-beto" });
  });

  it("a billing refusal pauses the master switch", async () => {
    let paused = "";
    const summary = await runBatchJob<string, unknown>({
      ...fakeBase({ value: EMPTY_JOB }, { state: "on" }, {
        pauseAi: async (reason: string) => {
          paused = reason;
        },
        classify: () => ({ stop: true, reason: "Sin crédito" }),
      }),
      due: async () => ["u1"],
      request: (id) => ({ key: id, params: {} }),
      submit: async () => {
        throw new Error("402");
      },
    });
    assert.equal(summary.state, "paused");
    assert.equal(paused, "Sin crédito");
  });

  it("caps people per run, most active first, and skips small or unchanged histories", () => {
    const people = Array.from({ length: 30 }, (_, index) => ({
      userId: `u${index}`,
      titles: index === 0 ? 5 : 50,
      signals: 100,
      lastActiveAt: new Date(NOW.getTime() - index * 1000),
      aiPortrait: index === 1,
      signalsAtPortrait: index === 1 ? 95 : 0,
    }));
    const due = duePortraits(people);
    assert.equal(due.length, PORTRAIT_MAX_PEOPLE_PER_RUN);
    assert.equal(due[0]?.userId, "u2", "u0 is too small, u1 moved only 5 signals");
  });
});
