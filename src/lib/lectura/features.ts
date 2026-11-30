import { TRAIT_COUNT } from "@/lib/adn/traits";

/**
 * FIL-I65-3 · the feature space La lectura reads: for every catalog title, its ADN traits and
 * three facts (quality, how well known, year), each standardized over the catalog. Titles with no
 * reading keep 0 (the catalog mean) on every trait and are marked low confidence. Pure; shared by
 * server and browser.
 */

/** Quality counts from this many IMDb votes (doc «Trial method»). */
export const QUALITY_MIN_VOTES = 1000;
export const QUALITY_DEFAULT = 5;

/** Traits, then quality, popularity, year. */
export const FACTS = ["quality", "popularity", "year"] as const;
export const DIMS = TRAIT_COUNT + FACTS.length;
export const QUALITY_DIM = TRAIT_COUNT;
export const POPULARITY_DIM = TRAIT_COUNT + 1;
export const YEAR_DIM = TRAIT_COUNT + 2;

export type FeatureRow = {
  id: string;
  /** ADN traits 0–100 in schema order, or null when the title has no reading. */
  traits: readonly number[] | null;
  confidence: number | null;
  imdbRating: number | null;
  imdbVotes: number | null;
  year: number | null;
};

export type FeatureSpace = {
  ids: string[];
  index: Map<string, number>;
  /** Row-major, `ids.length × DIMS`. */
  data: Float32Array;
  /** 1 when the title has an ADN reading. */
  read: Uint8Array;
  /** The model's confidence, 0–100 (0 without a reading). */
  confidence: Uint8Array;
};

const qualityOf = (row: FeatureRow) =>
  row.imdbRating != null && (row.imdbVotes ?? 0) >= QUALITY_MIN_VOTES ? row.imdbRating : QUALITY_DEFAULT;
const popularityOf = (row: FeatureRow) => Math.log10((row.imdbVotes ?? 0) + 10);

/** Builds the standardized space over every row given (the catalog). */
export const buildFeatureSpace = (rows: readonly FeatureRow[]): FeatureSpace => {
  const n = rows.length;
  const raw = new Float64Array(n * DIMS);
  const read = new Uint8Array(n);
  const confidence = new Uint8Array(n);
  const years = rows.flatMap((row) => (row.year != null ? [row.year] : []));
  const meanYear = years.length > 0 ? years.reduce((sum, value) => sum + value, 0) / years.length : 2000;
  rows.forEach((row, at) => {
    const base = at * DIMS;
    if (row.traits && row.traits.length === TRAIT_COUNT) {
      read[at] = 1;
      confidence[at] = Math.max(0, Math.min(100, row.confidence ?? 0));
      for (let dim = 0; dim < TRAIT_COUNT; dim += 1) raw[base + dim] = row.traits[dim]!;
    }
    raw[base + QUALITY_DIM] = qualityOf(row);
    raw[base + POPULARITY_DIM] = popularityOf(row);
    raw[base + YEAR_DIM] = row.year ?? meanYear;
  });
  const data = new Float32Array(n * DIMS);
  for (let dim = 0; dim < DIMS; dim += 1) {
    // Traits are standardized over the titles that have a reading; facts over every title.
    const isTrait = dim < TRAIT_COUNT;
    let count = 0;
    let sum = 0;
    for (let at = 0; at < n; at += 1) {
      if (isTrait && !read[at]) continue;
      sum += raw[at * DIMS + dim]!;
      count += 1;
    }
    const mean = count > 0 ? sum / count : 0;
    let variance = 0;
    for (let at = 0; at < n; at += 1) {
      if (isTrait && !read[at]) continue;
      variance += (raw[at * DIMS + dim]! - mean) ** 2;
    }
    const sd = count > 1 ? Math.sqrt(variance / count) : 0;
    for (let at = 0; at < n; at += 1) {
      if (isTrait && !read[at]) continue;
      data[at * DIMS + dim] = sd > 0 ? (raw[at * DIMS + dim]! - mean) / sd : 0;
    }
  }
  const ids = rows.map((row) => row.id);
  return { ids, index: new Map(ids.map((id, at) => [id, at])), data, read, confidence };
};

/** The feature vector of a row (a view, not a copy). */
export const featuresOf = (space: FeatureSpace, row: number) => space.data.subarray(row * DIMS, (row + 1) * DIMS);
