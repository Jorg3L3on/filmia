/**
 * FIL-I65-3 · La lectura's time budget: a 600-title library read against 10,000 catalog titles
 * must take under 500 ms on the dev machine. Synthetic data, no database. Run alone:
 *   npm run perf:lectura
 */
import { TRAIT_COUNT } from "../../src/lib/adn/traits";
import { seededRandom } from "../../src/lib/lab/simulate";
import { buildFeatureSpace, type FeatureRow } from "../../src/lib/lectura/features";
import { readTaste } from "../../src/lib/lectura/taste";

const random = seededRandom("perf-lectura");
const traits = () => Array.from({ length: TRAIT_COUNT }, () => Math.round(random() * 100));
const rows: FeatureRow[] = Array.from({ length: 10_600 }, (_, at) => ({
  id: `t-${at}`,
  traits: traits(),
  confidence: 70,
  imdbRating: 5 + random() * 3.5,
  imdbVotes: Math.round(random() * 200_000),
  year: 1960 + Math.floor(random() * 65),
}));
const space = buildFeatureSpace(rows);
const evidence = Array.from({ length: 600 }, (_, at) => ({ row: 10_000 + at, weight: at % 5 === 0 ? -0.6 : 0.8 }));
const candidates = Array.from({ length: 10_000 }, (_, at) => at);
readTaste(space, evidence, candidates.slice(0, 500));
const runs = Array.from({ length: 5 }, () => {
  const started = performance.now();
  readTaste(space, evidence, candidates);
  return performance.now() - started;
}).sort((a, b) => a - b);
const median = Math.round(runs[2]!);
console.log(`lectura_ms_600x10000 median ${median} (runs ${runs.map(Math.round).join(", ")})`);
if (median >= 500) {
  console.error("Over the 500 ms budget.");
  process.exitCode = 1;
}
