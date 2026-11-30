import { TRAITS, type DnaReading } from "@/lib/adn/traits";

/**
 * FIL-I65-2 · how closely a second model's reading agrees with the stored one, per trait: Pearson
 * correlation and mean absolute difference over a fixed sample. Counts only: no title travels.
 */

export const AGREEMENT_SAMPLE = 200;

export type TraitAgreement = { key: string; r: number | null; mad: number };

export type Agreement = {
  at: string;
  schemaVersion: number;
  model: string;
  titles: number;
  /** Mean of the per-trait correlations (traits with no spread are left out). */
  meanR: number | null;
  /** Mean absolute difference over every trait and title, in points (0–100). */
  mad: number;
  perTrait: TraitAgreement[];
};

export const pearson = (a: readonly number[], b: readonly number[]): number | null => {
  const n = Math.min(a.length, b.length);
  if (n < 3) return null;
  let sa = 0;
  let sb = 0;
  for (let index = 0; index < n; index += 1) {
    sa += a[index]!;
    sb += b[index]!;
  }
  const ma = sa / n;
  const mb = sb / n;
  let cov = 0;
  let va = 0;
  let vb = 0;
  for (let index = 0; index < n; index += 1) {
    const da = a[index]! - ma;
    const db = b[index]! - mb;
    cov += da * db;
    va += da * da;
    vb += db * db;
  }
  if (va === 0 || vb === 0) return null;
  return cov / Math.sqrt(va * vb);
};

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;

/** Agreement between pairs of readings of the same titles (first = stored, second = the check). */
export const measureAgreement = (
  pairs: ReadonlyArray<readonly [DnaReading, DnaReading]>,
  meta: { at: string; schemaVersion: number; model: string },
): Agreement => {
  const perTrait = TRAITS.map((trait, index) => {
    const first = pairs.map(([stored]) => stored.traits[index]!);
    const second = pairs.map(([, check]) => check.traits[index]!);
    const mad = first.length === 0 ? 0 : first.reduce((sum, value, at) => sum + Math.abs(value - second[at]!), 0) / first.length;
    const r = pearson(first, second);
    return { key: trait.key, r: r == null ? null : round(r, 3), mad: round(mad, 1) };
  });
  const rs = perTrait.flatMap((row) => (row.r == null ? [] : [row.r]));
  return {
    ...meta,
    titles: pairs.length,
    meanR: rs.length === 0 ? null : round(rs.reduce((sum, value) => sum + value, 0) / rs.length, 3),
    mad: round(perTrait.reduce((sum, row) => sum + row.mad, 0) / perTrait.length, 1),
    perTrait,
  };
};
