import type { Platform, TitleKind } from "@/db/enums";
import { TRAITS } from "@/lib/adn/traits";

/**
 * FIL-I65-4 · El motor de sesión: three bets, the next two-option question, answers as bounded
 * evidence, skip, undo, «más así / menos así» and hard limits, all as arithmetic over the
 * person's candidates (doc «Trial method», session simulation). Pure and synchronous: it runs in
 * the browser on every tap and on the server in the lab. Works with the AI switch off.
 *
 * The state is the list of what the person did; every score is recomputed from it, so undo
 * restores the previous order exactly.
 */

/** One candidate as the page receives it. Traits are 0–100 in schema order, or null when unread. */
export type SessionCandidate = {
  /** Catalog id. */
  id: string;
  tmdbId: number;
  kind: TitleKind;
  name: string;
  year: number | null;
  runtimeMinutes: number | null;
  posterPath: string | null;
  posterAmbient: string | null;
  imdbRating: number | null;
  rtScore: number | null;
  /** Where it streams: the person's platform first, else the first known one, or null. */
  platform: Platform | null;
  onMine: boolean;
  /** Already saved by the person (Quiero ver). */
  saved: boolean;
  /** Arrived on a platform lately. */
  recent: boolean;
  /** log10(IMDb votes + 10): how well known. */
  known: number;
  traits: readonly number[] | null;
  /** La lectura's standardized score (mean 0, sd 1 over the catalog). */
  base: number;
};

export const TAU = 1.5;
export const K = 1.5;
export const MAX_QUESTIONS = 8;
const SPREAD_CAP = 2;

export type Side = "high" | "low";

export type DialDef = { key: string; label: string; sides: readonly [string, string] };

/** Every trait, plus the year, how well known and the runtime. */
export const DIALS: readonly DialDef[] = [
  ...TRAITS.map((trait) => ({ key: trait.key, label: trait.label, sides: trait.sides })),
  { key: "year", label: "Época", sides: ["Clásica", "Reciente"] },
  { key: "known", label: "Qué tan conocida", sides: ["Poco conocida", "Muy conocida"] },
  { key: "runtime", label: "Duración", sides: ["Corta", "Larga"] },
];

export type Step =
  | { kind: "answer"; dial: string; split: number; side: Side }
  | { kind: "skip"; dial: string }
  | { kind: "react"; id: string; more: boolean }
  | { kind: "limit"; maxRuntime?: number; yearFrom?: number; yearTo?: number };

export type Question = { dial: string; split: number; label: string; sides: readonly [string, string] };

/**
 * The pool as the engine reads it: each dial standardized over the candidates (z units), NaN where
 * a title has no value. Built once per payload.
 */
export type Pool = {
  candidates: readonly SessionCandidate[];
  dials: Map<string, Float64Array>;
  base: Float64Array;
};

const zColumn = (values: ReadonlyArray<number | null>) => {
  const present = values.filter((value): value is number => value != null && Number.isFinite(value));
  const mean = present.length > 0 ? present.reduce((sum, value) => sum + value, 0) / present.length : 0;
  const sd = present.length > 1 ? Math.sqrt(present.reduce((sum, value) => sum + (value - mean) ** 2, 0) / present.length) : 0;
  return Float64Array.from(values, (value) => (value == null || !Number.isFinite(value) ? Number.NaN : sd > 0 ? (value - mean) / sd : 0));
};

export const buildPool = (candidates: readonly SessionCandidate[]): Pool => {
  const dials = new Map<string, Float64Array>();
  TRAITS.forEach((trait, at) => dials.set(trait.key, zColumn(candidates.map((candidate) => candidate.traits?.[at] ?? null))));
  dials.set("year", zColumn(candidates.map((candidate) => candidate.year)));
  dials.set("known", zColumn(candidates.map((candidate) => candidate.known)));
  // Runtime standardized like every dial (the trial's (minutes − 100) / 20 assumed films only:
  // with series' episode lengths in the pool it out-spread every other dial).
  dials.set("runtime", zColumn(candidates.map((candidate) => candidate.runtimeMinutes || null)));
  return { candidates, dials, base: Float64Array.from(candidates, (candidate) => TAU * candidate.base) };
};

/** log σ(x), stable for large |x|: bounded above by 0, so an answer only pushes the wrong side down. */
export const logSigmoid = (x: number) => (x >= 0 ? -Math.log1p(Math.exp(-x)) : x - Math.log1p(Math.exp(x)));

/** RMS trait distance (z units) between two candidates; NaN when either is unread. */
const traitDistance = (pool: Pool, a: number, b: number) => {
  let sum = 0;
  let n = 0;
  for (const trait of TRAITS) {
    const column = pool.dials.get(trait.key)!;
    const x = column[a]!;
    const y = column[b]!;
    if (Number.isNaN(x) || Number.isNaN(y)) return Number.NaN;
    sum += (x - y) ** 2;
    n += 1;
  }
  return n > 0 ? Math.sqrt(sum / n) : Number.NaN;
};

const median = (values: number[]) => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
};

const passesLimits = (candidate: SessionCandidate, steps: readonly Step[]) => {
  for (const step of steps) {
    if (step.kind !== "limit") continue;
    if (step.maxRuntime != null && candidate.runtimeMinutes != null && candidate.runtimeMinutes > step.maxRuntime) return false;
    if (step.yearFrom != null && (candidate.year ?? 0) < step.yearFrom) return false;
    if (step.yearTo != null && (candidate.year ?? 9999) > step.yearTo) return false;
  }
  return true;
};

/** Scores of every candidate after `steps`. A title outside a hard limit gets −Infinity. */
export const scoresAfter = (pool: Pool, steps: readonly Step[]): Float64Array => {
  const scores = Float64Array.from(pool.base);
  for (const step of steps) {
    if (step.kind === "answer") {
      const column = pool.dials.get(step.dial);
      if (!column) continue;
      const sign = step.side === "high" ? 1 : -1;
      for (let at = 0; at < scores.length; at += 1) {
        const value = column[at]!;
        if (!Number.isNaN(value)) scores[at]! += logSigmoid(sign * K * (value - step.split));
      }
    } else if (step.kind === "react") {
      const anchor = pool.candidates.findIndex((candidate) => candidate.id === step.id);
      if (anchor < 0) continue;
      const distances = Float64Array.from(pool.candidates, (_, at) => traitDistance(pool, anchor, at));
      const typical = median([...distances].filter((value) => !Number.isNaN(value)));
      const sign = step.more ? 1 : -1;
      for (let at = 0; at < scores.length; at += 1) {
        const distance = distances[at]!;
        if (!Number.isNaN(distance)) scores[at]! += logSigmoid(sign * K * (typical - distance));
      }
      // «Menos así» also puts that title itself out of reach of the first screen.
      if (!step.more) scores[anchor]! -= 10;
    }
  }
  if (steps.some((step) => step.kind === "limit")) {
    pool.candidates.forEach((candidate, at) => {
      if (!passesLimits(candidate, steps)) scores[at] = Number.NEGATIVE_INFINITY;
    });
  }
  return scores;
};

/** Dials already answered or skipped. */
export const askedDials = (steps: readonly Step[]) =>
  new Set(steps.flatMap((step) => (step.kind === "answer" || step.kind === "skip" ? [step.dial] : [])));

const weightsOf = (scores: Float64Array) => {
  let max = Number.NEGATIVE_INFINITY;
  for (const score of scores) if (score > max) max = score;
  return Float64Array.from(scores, (score) => (Number.isFinite(score) ? Math.exp(score - max) : 0));
};

/** Weighted median of a dial over the titles that have it. */
const weightedMedian = (values: Float64Array, weights: Float64Array) => {
  const items: Array<[number, number]> = [];
  let total = 0;
  for (let at = 0; at < values.length; at += 1) {
    const value = values[at]!;
    const weight = weights[at]!;
    if (Number.isNaN(value) || weight <= 0) continue;
    items.push([value, weight]);
    total += weight;
  }
  if (items.length === 0 || total <= 0) return null;
  items.sort((a, b) => a[0] - b[0]);
  let running = 0;
  for (const [value, weight] of items) {
    running += weight;
    if (running >= total / 2) return { split: value, total };
  }
  return { split: items[items.length - 1]![0], total };
};

/** The next question: the unasked dial whose plausible titles disagree most. Null after MAX_QUESTIONS or when none splits. */
export const nextQuestion = (pool: Pool, steps: readonly Step[], scores = scoresAfter(pool, steps)): Question | null => {
  const asked = askedDials(steps);
  if (asked.size >= MAX_QUESTIONS) return null;
  const weights = weightsOf(scores);
  let best: { dial: DialDef; split: number; spread: number } | null = null;
  for (const dial of DIALS) {
    if (asked.has(dial.key)) continue;
    const values = pool.dials.get(dial.key)!;
    const middle = weightedMedian(values, weights);
    if (!middle) continue;
    let spread = 0;
    for (let at = 0; at < values.length; at += 1) {
      const value = values[at]!;
      if (Number.isNaN(value) || weights[at]! <= 0) continue;
      spread += weights[at]! * Math.min(SPREAD_CAP, Math.abs(value - middle.split));
    }
    spread /= middle.total;
    if (spread > 1e-9 && (!best || spread > best.spread)) best = { dial, split: middle.split, spread };
  }
  return best ? { dial: best.dial.key, split: best.split, label: best.dial.label, sides: best.dial.sides } : null;
};

/** Candidate indices, best first (titles out of a hard limit left out). */
export const orderOf = (scores: Float64Array) =>
  Array.from({ length: scores.length }, (_, at) => at)
    .filter((at) => Number.isFinite(scores[at]!))
    .sort((a, b) => scores[b]! - scores[a]! || a - b);

/** How many titles are still in play: within reach of the best (score within 3 of the top). */
export const inPlay = (scores: Float64Array) => {
  let max = Number.NEGATIVE_INFINITY;
  for (const score of scores) if (score > max) max = score;
  let count = 0;
  for (const score of scores) if (Number.isFinite(score) && score >= max - 3) count += 1;
  return count;
};

export type Bet = { kind: "segura" | "guardada" | "sorpresa" | "otra"; index: number };

/** Near the top: the first 30 of the order. */
const NEAR_TOP = 30;

/**
 * Three distinct bets: la segura (best well-known title), la tenías guardada (best saved title on
 * the person's platforms, when one is near the top), la sorpresa (best little-known title near the
 * top). A bet that has no candidate is filled by the next best title («otra»), never a repeat.
 */
export const threeBets = (pool: Pool, scores: Float64Array): Bet[] => {
  const order = orderOf(scores);
  const known = pool.dials.get("known")!;
  const taken = new Set<number>();
  const pick = (kind: Bet["kind"], test: (at: number) => boolean, within = order.length): Bet | null => {
    const found = order.slice(0, within).find((at) => !taken.has(at) && test(at));
    if (found == null) return null;
    taken.add(found);
    return { kind, index: found };
  };
  const bets: Bet[] = [];
  const segura = pick("segura", (at) => !pool.candidates[at]!.saved && (Number.isNaN(known[at]!) || known[at]! >= 0.3)) ?? pick("segura", (at) => !pool.candidates[at]!.saved);
  if (segura) bets.push(segura);
  const guardada = pick("guardada", (at) => pool.candidates[at]!.saved && pool.candidates[at]!.onMine, NEAR_TOP);
  if (guardada) bets.push(guardada);
  const sorpresa = pick("sorpresa", (at) => !pool.candidates[at]!.saved && !Number.isNaN(known[at]!) && known[at]! < -0.3, NEAR_TOP * 2);
  if (sorpresa) bets.push(sorpresa);
  while (bets.length < 3) {
    const next = pick("otra", (at) => !pool.candidates[at]!.saved) ?? pick("otra", () => true);
    if (!next) break;
    bets.push(next);
  }
  return bets;
};

/** Undo the last step of a kind other than a limit (or the last step at all). */
export const undo = (steps: readonly Step[], at = steps.length - 1) => steps.filter((_, index) => index !== at);

/** The two traits that most set a candidate apart from the pool (for reasons): highest positive z. */
export const standoutTraits = (pool: Pool, index: number, count = 2) =>
  TRAITS.map((trait) => ({ key: trait.key, label: trait.label, z: pool.dials.get(trait.key)![index]! }))
    .filter((item) => !Number.isNaN(item.z) && item.z > 0.8)
    .sort((a, b) => b.z - a.z)
    .slice(0, count);

