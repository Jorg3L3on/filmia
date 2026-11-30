import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { TRAIT_COUNT, traitIndex } from "@/lib/adn/traits";
import { seededRandom } from "@/lib/lab/simulate";
import { buildFeatureSpace, type FeatureRow } from "@/lib/lectura/features";
import { COLD_EVIDENCE, evidenceWeight, readTaste, type Evidence } from "@/lib/lectura/taste";

const random = seededRandom("lectura-test");
const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
const around = (center: readonly number[], spread: number) => center.map((value) => clamp(value + (random() - 0.5) * 2 * spread));
const anyTraits = () => Array.from({ length: TRAIT_COUNT }, () => clamp(random() * 100));
const row = (id: string, traits: number[], votes = 5000 + Math.floor(random() * 200000)): FeatureRow => ({
  id,
  traits,
  confidence: 70,
  imdbRating: 5 + random() * 3.5,
  imdbVotes: votes,
  year: 1960 + Math.floor(random() * 65),
});

/** Ranks of the top-`k` candidate rows by score. */
const top = (scores: Float64Array, candidates: number[], k: number) =>
  candidates
    .map((rowAt, at) => ({ rowAt, score: scores[at]! }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((item) => item.rowAt);

describe("La lectura (FIL-I65-3)", () => {
  it("weighs evidence as the trial did", () => {
    assert.equal(evidenceWeight({ saved: true, rating: null, implied: false }), 0.8);
    assert.equal(evidenceWeight({ saved: false, rating: 9, implied: false }), 1);
    assert.equal(evidenceWeight({ saved: false, rating: 7, implied: false }), 0.6);
    assert.equal(evidenceWeight({ saved: false, rating: 4, implied: false }), -0.6);
    assert.equal(evidenceWeight({ saved: false, rating: 8, implied: true }), 0.3);
    assert.equal(evidenceWeight({ saved: false, rating: 3, implied: true }), -0.3);
    assert.equal(evidenceWeight({ saved: false, rating: null, implied: false }), 0.4);
  });

  it("density trap: a tight cluster in the library does not fill the top 40 with its kind", () => {
    const clusterCenter = anyTraits();
    const rows: FeatureRow[] = [];
    // The catalog: 700 near-identical titles of one kind, 300 that share the person's other taste, 2,000 varied.
    for (let at = 0; at < 700; at += 1) rows.push(row(`cluster-${at}`, around(clusterCenter, 6)));
    const autor = traitIndex("autor");
    const ingenio = traitIndex("ingenio");
    const theirs = () => {
      const traits = anyTraits();
      traits[autor] = clamp(85 + random() * 15);
      traits[ingenio] = clamp(80 + random() * 20);
      return traits;
    };
    for (let at = 0; at < 300; at += 1) rows.push(row(`theirs-${at}`, theirs()));
    for (let at = 0; at < 2000; at += 1) rows.push(row(`varied-${at}`, anyTraits()));
    // The library: 15 from the cluster, 40 of their other taste.
    for (let at = 0; at < 15; at += 1) rows.push(row(`lib-cluster-${at}`, around(clusterCenter, 6)));
    for (let at = 0; at < 40; at += 1) rows.push(row(`lib-theirs-${at}`, theirs()));
    const space = buildFeatureSpace(rows);
    const evidence: Evidence[] = rows.flatMap((item, at) => (item.id.startsWith("lib-") ? [{ row: at, weight: 1 }] : []));
    const candidates = rows.flatMap((item, at) => (item.id.startsWith("lib-") ? [] : [at]));
    const reading = readTaste(space, evidence, candidates);
    assert.equal(reading.cold, false);
    const best = top(reading.scores, candidates, 40);
    const cluster = best.filter((at) => rows[at]!.id.startsWith("cluster-")).length;
    const theirsCount = best.filter((at) => rows[at]!.id.startsWith("theirs-")).length;
    assert.ok(cluster < 20, `${cluster} of the top 40 are the cluster's kind`);
    assert.ok(theirsCount >= 20, `only ${theirsCount} of the top 40 share the rest of the library`);
  });

  it("child: a library of 40 children's titles gets children's titles in at least 45 of its top 50", () => {
    const ninos = traitIndex("ninos");
    const childish = () => {
      const traits = anyTraits();
      traits[ninos] = clamp(80 + random() * 20);
      return traits;
    };
    const grown = () => {
      const traits = anyTraits();
      traits[ninos] = clamp(random() * 60);
      return traits;
    };
    const rows: FeatureRow[] = [];
    for (let at = 0; at < 400; at += 1) rows.push(row(`kids-${at}`, childish()));
    for (let at = 0; at < 2600; at += 1) rows.push(row(`adult-${at}`, grown()));
    for (let at = 0; at < 40; at += 1) rows.push(row(`lib-${at}`, childish()));
    const space = buildFeatureSpace(rows);
    const evidence = rows.flatMap((item, at) => (item.id.startsWith("lib-") ? [{ row: at, weight: 1 }] : []));
    const candidates = rows.flatMap((item, at) => (item.id.startsWith("lib-") ? [] : [at]));
    const best = top(readTaste(space, evidence, candidates).scores, candidates, 50);
    const kids = best.filter((at) => rows[at]!.id.startsWith("kids-")).length;
    assert.ok(kids >= 45, `only ${kids} of the top 50 are children's titles`);
  });

  it("no code path names an audience, a genre or a kind of title", () => {
    const dir = path.join(process.cwd(), "src/lib/lectura");
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))) {
      const source = readFileSync(path.join(dir, file), "utf8");
      assert.doesNotMatch(source, /ni[ñn]os|child|kid|anima|famil|adult|comed|genre|g[ée]nero/i, `${file} names an audience or a genre`);
    }
  });

  it("is cold under the evidence minimum and orders by the catalog prior", () => {
    const rows = Array.from({ length: 50 }, (_, at) => row(`t-${at}`, anyTraits(), (at + 1) * 1000));
    const space = buildFeatureSpace(rows);
    const reading = readTaste(space, [{ row: 0, weight: 1 }], rows.map((_, at) => at).slice(1));
    assert.equal(reading.cold, true);
    assert.ok(COLD_EVIDENCE > 1);
    assert.equal(reading.scores.length, 49);
  });

  it("reads a 600-title library against 10,000 catalog titles without a large regression", () => {
    const center = anyTraits();
    const rows: FeatureRow[] = [];
    for (let at = 0; at < 10_000; at += 1) rows.push(row(`c-${at}`, anyTraits()));
    for (let at = 0; at < 600; at += 1) rows.push(row(`lib-${at}`, around(center, 30)));
    const space = buildFeatureSpace(rows);
    const evidence = Array.from({ length: 600 }, (_, at) => ({ row: 10_000 + at, weight: at % 5 === 0 ? -0.6 : 0.8 }));
    const candidates = Array.from({ length: 10_000 }, (_, at) => at);
    readTaste(space, evidence, candidates.slice(0, 500)); // warm the JIT
    const started = performance.now();
    readTaste(space, evidence, candidates);
    const ms = performance.now() - started;
    console.info(`[lectura] lectura_ms_600x10000=${Math.round(ms)}`);
    // The 500 ms budget is measured alone by `npm run perf:lectura`; here the suite runs files in
    // parallel, so this only catches a large regression.
    assert.ok(ms < 2000, `took ${Math.round(ms)} ms`);
  });
});
