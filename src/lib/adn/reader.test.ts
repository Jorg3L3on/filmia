import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { measureAgreement, pearson } from "@/lib/adn/agreement";
import { fakeDnaAnswer } from "@/lib/adn/fake-reader";
import { DNA_AGREEMENT_MODEL, DNA_MODEL, buildDnaParams, describeTitle, dnaInputHash, needsReading, parseDnaAnswer, type DnaTitle } from "@/lib/adn/reader";
import { DNA_SCHEMA_VERSION, TRAITS, TRAIT_COUNT } from "@/lib/adn/traits";

const title: DnaTitle = {
  catalogId: "c0ffee",
  kind: "MOVIE",
  name: "Dr. Insólito",
  originalName: "Dr. Strangelove",
  year: 1964,
  directors: ["Stanley Kubrick"],
  genres: ["Comedia", "Bélica"],
  keywords: ["satire", "cold war", "nuclear bomb"],
  overview: "Un general enloquecido ordena un ataque nuclear.",
};

const answer = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({ ...Object.fromEntries(TRAITS.map((trait, index) => [trait.key, (index * 7) % 101])), age: 12, conf: 90, ...overrides });

describe("ADN reader (FIL-I65-2)", () => {
  it("keeps the schema under 30 traits with a definition and two anchors each", () => {
    assert.ok(TRAIT_COUNT >= 15 && TRAIT_COUNT < 30);
    assert.equal(new Set(TRAITS.map((trait) => trait.key)).size, TRAIT_COUNT);
    for (const trait of TRAITS) {
      assert.ok(trait.definition.length > 5);
      assert.equal(trait.anchors.length, 2);
      assert.equal(trait.sides.length, 2);
    }
  });

  it("sends catalog facts only: no account, library or person data", () => {
    const params = buildDnaParams(title);
    assert.equal(params.model, DNA_MODEL);
    assert.equal(params.messages.length, 1);
    assert.equal(params.messages[0]!.content, describeTitle(title));
    const sent = JSON.stringify(params);
    // The catalog id is not sent either: the batch runner maps opaque custom_ids back.
    assert.ok(!sent.includes(title.catalogId));
    for (const field of ["userId", "email", "rating", "watched", "library", "saved", "@"]) {
      assert.ok(!sent.includes(field), `request mentions ${field}`);
    }
    assert.match(params.messages[0]!.content, /Directed by: Stanley Kubrick/);
    assert.match(params.messages[0]!.content, /Keywords: satire, cold war, nuclear bomb/);
  });

  it("turns thinking off the way each model accepts (Sonnet 5.5 rejects «disabled»)", () => {
    assert.deepEqual(buildDnaParams(title).thinking, { type: "disabled" });
    assert.deepEqual(buildDnaParams(title, DNA_AGREEMENT_MODEL).thinking, { type: "between_tools" });
    assert.equal(buildDnaParams(title, DNA_AGREEMENT_MODEL).output_config.effort, "low");
  });

  it("reads a valid answer and rejects missing traits, out-of-range values and junk", () => {
    const reading = parseDnaAnswer(answer());
    assert.ok(reading);
    assert.equal(reading.traits.length, TRAIT_COUNT);
    assert.equal(reading.age, 12);
    assert.equal(reading.confidence, 90);
    assert.equal(parseDnaAnswer(answer({ risa: 101 })), null);
    assert.equal(parseDnaAnswer(answer({ miedo: -1 })), null);
    assert.equal(parseDnaAnswer(answer({ tierno: 40.5 })), null);
    assert.equal(parseDnaAnswer(answer({ age: 30 })), null);
    assert.equal(parseDnaAnswer(answer({ conf: "alta" })), null);
    const missing = JSON.parse(answer()) as Record<string, unknown>;
    delete missing.violencia;
    assert.equal(parseDnaAnswer(JSON.stringify(missing)), null);
    assert.equal(parseDnaAnswer("no json"), null);
    assert.equal(parseDnaAnswer("[1,2,3]"), null);
    assert.equal(parseDnaAnswer(null), null);
  });

  it("queues a new reading when the title's facts or the schema change", () => {
    const hash = dnaInputHash(title);
    assert.equal(dnaInputHash({ ...title }), hash);
    assert.equal(needsReading(null, hash), true);
    assert.equal(needsReading({ inputHash: hash, schemaVersion: DNA_SCHEMA_VERSION }, hash), false);
    assert.equal(needsReading({ inputHash: hash, schemaVersion: DNA_SCHEMA_VERSION - 1 }, hash), true);
    const changed = dnaInputHash({ ...title, overview: "Otra sinopsis." });
    assert.notEqual(changed, hash);
    assert.equal(needsReading({ inputHash: hash, schemaVersion: DNA_SCHEMA_VERSION }, changed), true);
  });

  it("measures agreement per trait", () => {
    assert.equal(pearson([1, 2, 3, 4], [2, 4, 6, 8]), 1);
    assert.equal(pearson([1, 1, 1], [1, 2, 3]), null);
    const base = Array.from({ length: 10 }, (_, index) => ({ traits: TRAITS.map((_, at) => (index * 9 + at * 3) % 100), age: 10, confidence: 80 }));
    const same = measureAgreement(base.map((reading) => [reading, reading] as const), { at: "2026-11-30T00:00:00.000Z", schemaVersion: 1, model: "m" });
    assert.equal(same.meanR, 1);
    assert.equal(same.mad, 0);
    const shifted = measureAgreement(
      base.map((reading) => [reading, { ...reading, traits: reading.traits.map((value) => Math.min(100, value + 5)) }] as const),
      { at: "2026-11-30T00:00:00.000Z", schemaVersion: 1, model: "m" },
    );
    assert.ok(shifted.mad > 3 && shifted.mad <= 5);
    assert.equal(shifted.perTrait.length, TRAIT_COUNT);
  });

  it("the local fake reader answers in the same valid shape", () => {
    const reading = parseDnaAnswer(fakeDnaAnswer(describeTitle(title)));
    assert.ok(reading);
    const kids = parseDnaAnswer(fakeDnaAnswer(describeTitle({ ...title, genres: ["Animación", "Familia"], keywords: [] })))!;
    const ninos = TRAITS.findIndex((trait) => trait.key === "ninos");
    assert.ok(kids.traits[ninos]! > reading.traits[ninos]!);
  });
});
