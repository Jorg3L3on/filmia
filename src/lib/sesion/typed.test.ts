import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildTypedParams, parseTypedAnswer, readTypedRequest, typedSteps } from "@/lib/sesion/typed";

const deps = (answer: string | null, state = "on") => {
  const sent: unknown[] = [];
  let calls = 0;
  return {
    sent,
    calls: () => calls,
    deps: {
      gate: async () => ({ state }),
      countCall: () => {
        calls += 1;
      },
      ask: async (params: unknown) => {
        sent.push(params);
        return answer;
      },
    },
  };
};

describe("Typed request (FIL-I65-4)", () => {
  it("turns a request into answers and limits, sending only the words", async () => {
    const fake = deps(JSON.stringify({ answers: [{ dial: "risa", side: "high" }, { dial: "raro", side: "high" }], maxRuntime: 100, yearFrom: 1990, yearTo: 1999 }));
    const result = await readTypedRequest("algo corto y raro de los 90 para reír", fake.deps);
    assert.ok(result.ok);
    assert.deepEqual(result.reading, { answers: [{ dial: "risa", side: "high" }, { dial: "raro", side: "high" }], maxRuntime: 100, yearFrom: 1990, yearTo: 1999 });
    assert.equal(fake.calls(), 1);
    const params = fake.sent[0] as ReturnType<typeof buildTypedParams>;
    assert.equal(params.messages.length, 1);
    assert.equal(params.messages[0]!.content, "algo corto y raro de los 90 para reír");
    const steps = typedSteps(result.reading, () => 0.25);
    assert.deepEqual(steps[0], { kind: "limit", maxRuntime: 100, yearFrom: 1990, yearTo: 1999 });
    assert.deepEqual(steps[1], { kind: "answer", dial: "risa", split: 0.25, side: "high" });
  });

  it("refuses with the AI switch off and sends nothing", async () => {
    for (const state of ["off", "paused", "no-key"]) {
      const fake = deps("{}", state);
      const result = await readTypedRequest("algo de miedo", fake.deps);
      assert.equal(result.ok, false);
      assert.equal(fake.sent.length, 0);
      assert.equal(fake.calls(), 0);
    }
  });

  it("drops unknown or repeated dials, insane limits and junk", () => {
    const reading = parseTypedAnswer(JSON.stringify({ answers: [{ dial: "edad", side: "high" }, { dial: "miedo", side: "low" }, { dial: "miedo", side: "high" }, { dial: "risa", side: "medio" }], maxRuntime: 5, yearFrom: 2010, yearTo: 1990 }));
    assert.deepEqual(reading, { answers: [{ dial: "miedo", side: "low" }] });
    assert.equal(parseTypedAnswer("hola"), null);
    assert.equal(parseTypedAnswer(null), null);
  });

  it("says when it did not understand", async () => {
    const result = await readTypedRequest("asdf", deps(JSON.stringify({ answers: [] })).deps);
    assert.equal(result.ok, false);
  });
});
