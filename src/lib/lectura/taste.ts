import { TRAIT_COUNT } from "@/lib/adn/traits";
import { DIMS, POPULARITY_DIM, QUALITY_DIM, type FeatureSpace } from "@/lib/lectura/features";

/**
 * FIL-I65-3 · La lectura: a person's taste as what sets their choices apart from the catalog,
 * never closeness to what they liked (pinned decision; closeness piled onto the densest corner of
 * the catalog in the trial). Two readings, blended by rank (doc «Trial method»):
 *
 * - line: logistic regression, the person's positive evidence against the catalog as background
 *   (weighted so both sides weigh the same) plus the titles they rated low; L2 penalty.
 * - lift: a density ratio, how much more of the person's evidence sits near a title than of the
 *   catalog (Gaussian kernel on the traits).
 *
 * No rule about who the viewer is or what a kind of title should get: two people differ only in
 * their evidence. Pure; shared by server and browser.
 */

/** How much one library entry says, and in which direction (doc «Trial method»). */
export type EvidenceInput = { saved: boolean; rating: number | null; implied: boolean };

export const EVIDENCE_WEIGHTS = {
  saved: 0.8,
  stars8: 1,
  stars7: 0.6,
  starsLow: -0.6,
  gameHigh: 0.3,
  gameLow: -0.3,
  unratedWatch: 0.4,
} as const;

export const evidenceWeight = (entry: EvidenceInput): number => {
  if (entry.saved) return EVIDENCE_WEIGHTS.saved;
  const rating = entry.rating;
  if (rating == null) return EVIDENCE_WEIGHTS.unratedWatch;
  if (entry.implied) return rating >= 8 ? EVIDENCE_WEIGHTS.gameHigh : rating <= 5 ? EVIDENCE_WEIGHTS.gameLow : 0;
  if (rating >= 8) return EVIDENCE_WEIGHTS.stars8;
  if (rating === 7) return EVIDENCE_WEIGHTS.stars7;
  if (rating <= 5) return EVIDENCE_WEIGHTS.starsLow;
  return 0;
};

/** Under this many pieces of evidence the person is cold: the catalog prior orders for them. */
export const COLD_EVIDENCE = 8;

export const LINE_STEPS = 400;
export const LINE_RATE = 0.5;
export const LINE_L2 = 0.01;
export const LIFT_SIGMA = 0.8;
export const LIFT_EPS = 0.02;
export const BLEND_LINE = 0.6;
/** Caps that keep a large library and catalog inside the time budget (deterministic samples). */
export const BACKGROUND_CAP = 4000;
export const LIFT_EVIDENCE_CAP = 200;
export const LIFT_BACKGROUND_CAP = 250;

export type Evidence = { row: number; weight: number };

export type LineModel = { weights: Float64Array; bias: number };

/** Every `step`-th row by a stable stride, at most `cap` of them. */
const sampleRows = (rows: readonly number[], cap: number): number[] => {
  if (rows.length <= cap) return [...rows];
  const stride = rows.length / cap;
  return Array.from({ length: cap }, (_, at) => rows[Math.floor(at * stride)]!);
};

/** Fits the line: positives = positive evidence; negatives = the background (balanced) + negative evidence. */
export const fitLine = (space: FeatureSpace, evidence: readonly Evidence[], background: readonly number[]): LineModel => {
  const positives = evidence.filter((item) => item.weight > 0);
  const negatives = evidence.filter((item) => item.weight < 0);
  const positiveWeight = positives.reduce((sum, item) => sum + item.weight, 0);
  const sample = sampleRows(background, BACKGROUND_CAP);
  const each = sample.length > 0 ? positiveWeight / sample.length : 0;
  const rows: number[] = [];
  const labels: number[] = [];
  const weights: number[] = [];
  for (const item of positives) {
    rows.push(item.row);
    labels.push(1);
    weights.push(item.weight);
  }
  for (const row of sample) {
    rows.push(row);
    labels.push(0);
    weights.push(each);
  }
  for (const item of negatives) {
    rows.push(item.row);
    labels.push(0);
    weights.push(-item.weight);
  }
  const total = weights.reduce((sum, value) => sum + value, 0) || 1;
  const w = new Float64Array(DIMS);
  let bias = 0;
  const gradient = new Float64Array(DIMS);
  const data = space.data;
  for (let step = 0; step < LINE_STEPS; step += 1) {
    gradient.fill(0);
    let gradientBias = 0;
    for (let at = 0; at < rows.length; at += 1) {
      const base = rows[at]! * DIMS;
      let z = bias;
      for (let dim = 0; dim < DIMS; dim += 1) z += w[dim]! * data[base + dim]!;
      const error = (1 / (1 + Math.exp(-z)) - labels[at]!) * weights[at]!;
      gradientBias += error;
      for (let dim = 0; dim < DIMS; dim += 1) gradient[dim]! += error * data[base + dim]!;
    }
    for (let dim = 0; dim < DIMS; dim += 1) w[dim]! -= LINE_RATE * (gradient[dim]! / total + LINE_L2 * w[dim]!);
    bias -= LINE_RATE * (gradientBias / total);
  }
  return { weights: w, bias };
};

export const lineScore = (space: FeatureSpace, model: LineModel, row: number) => {
  const base = row * DIMS;
  let z = model.bias;
  for (let dim = 0; dim < DIMS; dim += 1) z += model.weights[dim]! * space.data[base + dim]!;
  return z;
};

/** The trait columns of some rows, packed contiguously (`rows.length × TRAIT_COUNT`). */
const packTraits = (space: FeatureSpace, rows: readonly number[]) => {
  const out = new Float32Array(rows.length * TRAIT_COUNT);
  rows.forEach((row, at) => out.set(space.data.subarray(row * DIMS, row * DIMS + TRAIT_COUNT), at * TRAIT_COUNT));
  return out;
};

/** Sum over packed rows of weight × Gaussian kernel (mean squared trait difference) to `point`. */
const kernelSum = (point: Float32Array, packed: Float32Array, weights: Float64Array | null, scale: number) => {
  const count = packed.length / TRAIT_COUNT;
  let sum = 0;
  for (let at = 0; at < count; at += 1) {
    const base = at * TRAIT_COUNT;
    let d2 = 0;
    for (let dim = 0; dim < TRAIT_COUNT; dim += 1) {
      const diff = point[dim]! - packed[base + dim]!;
      d2 += diff * diff;
    }
    const k = Math.exp(d2 * scale);
    sum += weights ? weights[at]! * k : k;
  }
  return sum;
};

/** The density ratio of each candidate: person's positive evidence near it over catalog near it. */
export const liftScores = (space: FeatureSpace, evidence: readonly Evidence[], background: readonly number[], candidates: readonly number[]) => {
  // A stride sample keeps the spread of a large library (the strongest-first order would keep one corner).
  const readPositives = evidence.filter((item) => item.weight > 0 && space.read[item.row]).sort((a, b) => a.row - b.row);
  const positives = sampleRows(
    readPositives.map((_, at) => at),
    LIFT_EVIDENCE_CAP,
  ).map((at) => readPositives[at]!);
  const sample = sampleRows(
    background.filter((row) => space.read[row]),
    LIFT_BACKGROUND_CAP,
  );
  const out = new Float64Array(candidates.length);
  if (positives.length === 0 || sample.length === 0) return out;
  const near = packTraits(space, positives.map((item) => item.row));
  const nearWeights = Float64Array.from(positives, (item) => item.weight);
  const weightSum = nearWeights.reduce((sum, value) => sum + value, 0) || 1;
  const crowd = packTraits(space, sample);
  const scale = -1 / (TRAIT_COUNT * 2 * LIFT_SIGMA * LIFT_SIGMA);
  const point = new Float32Array(TRAIT_COUNT);
  for (let at = 0; at < candidates.length; at += 1) {
    const candidate = candidates[at]!;
    if (!space.read[candidate]) continue;
    point.set(space.data.subarray(candidate * DIMS, candidate * DIMS + TRAIT_COUNT));
    const mine = kernelSum(point, near, nearWeights, scale) / weightSum;
    const theirs = kernelSum(point, crowd, null, scale) / sample.length;
    out[at] = Math.log((LIFT_EPS + mine) / (LIFT_EPS + theirs));
  }
  return out;
};

/** Rank position of each value among `values`, 1 = best, 0 = worst (ties share the mean). */
export const rankPositions = (values: Float64Array) => {
  const n = values.length;
  const out = new Float64Array(n);
  if (n <= 1) return out.fill(1);
  const order = Array.from({ length: n }, (_, at) => at).sort((a, b) => values[a]! - values[b]!);
  let at = 0;
  while (at < n) {
    let end = at;
    while (end + 1 < n && values[order[end + 1]!] === values[order[at]!]) end += 1;
    const position = (at + end) / 2 / (n - 1);
    for (let k = at; k <= end; k += 1) out[order[k]!] = position;
    at = end + 1;
  }
  return out;
};

/** z-scores of a vector (all 0 when it has no spread). */
export const standardize = (values: Float64Array) => {
  const n = values.length;
  if (n === 0) return values;
  let mean = 0;
  for (const value of values) mean += value;
  mean /= n;
  let variance = 0;
  for (const value of values) variance += (value - mean) ** 2;
  const sd = Math.sqrt(variance / n);
  return Float64Array.from(values, (value) => (sd > 0 ? (value - mean) / sd : 0));
};

export type Reading = {
  /** Blended score per candidate (aligned with `candidates`), standardized: mean 0, sd 1. */
  scores: Float64Array;
  cold: boolean;
  evidence: number;
  line: LineModel | null;
};

/** The catalog prior a cold reading uses: quality and how well known. */
export const priorScores = (space: FeatureSpace, candidates: readonly number[]) =>
  standardize(Float64Array.from(candidates, (row) => space.data[row * DIMS + QUALITY_DIM]! + space.data[row * DIMS + POPULARITY_DIM]!));

/**
 * The person's reading of `candidates` (rows of the space). `evidence` rows must not be among the
 * candidates being judged for them; the background is the candidates themselves (the catalog the
 * person could be shown).
 */
export const readTaste = (space: FeatureSpace, evidence: readonly Evidence[], candidates: readonly number[]): Reading => {
  const useful = evidence.filter((item) => item.weight !== 0);
  if (useful.filter((item) => item.weight > 0).length < COLD_EVIDENCE) {
    return { scores: priorScores(space, candidates), cold: true, evidence: useful.length, line: null };
  }
  const line = fitLine(space, useful, candidates);
  const lineValues = Float64Array.from(candidates, (row) => lineScore(space, line, row));
  const lift = liftScores(space, useful, candidates, candidates);
  const lineRank = rankPositions(lineValues);
  const liftRank = rankPositions(lift);
  const blended = Float64Array.from(candidates, (_, at) => BLEND_LINE * lineRank[at]! + (1 - BLEND_LINE) * liftRank[at]!);
  return { scores: standardize(blended), cold: false, evidence: useful.length, line };
};
