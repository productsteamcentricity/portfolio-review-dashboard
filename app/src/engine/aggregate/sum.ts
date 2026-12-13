// Sums of values that may be missing (architecture §8; DATA_DICTIONARY §2). A missing value is never added as 0: it
// is counted, and the caller decides what a partial sum means (coverage, OD-18, KI-007).

import type { Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';

export type SumResult = {
  /** The sum of the present values, added in array order; 0 when none is present (check `present`). */
  sum: number;
  present: number;
  missing: number;
  /** Missing values whose status is INVALID SOURCE DATA (counted in `missing` too). */
  invalid: number;
};

export function sumPresent(values: readonly Value<number>[]): SumResult {
  let sum = 0;
  let present = 0;
  let missing = 0;
  let invalid = 0;
  for (const v of values) {
    if (v.kind === 'value') {
      sum = present === 0 ? v.v : sum + v.v;
      present++;
    } else {
      missing++;
      if (v.status === STATUS.INVALID_SOURCE) invalid++;
    }
  }
  return { sum, present, missing, invalid };
}

/**
 * A money total in Crore that is zero to the paisa is zero (W-153; the Moderator's decisions D149 (2), D152 (F2) and
 * D154 (1) under the owner's delegation of 10 Dec 2026, which he can overturn). `floatSum` is the caller's own sum of
 * `partsCr` (added in its order); `partsCr` are the same values. The decision is taken on ONE accurate (Neumaier
 * compensated) sum of the parts in paise (1 Cr = 1e9 paise), rounded to the paisa once: never on paise rounded part by
 * part, since a base file can carry sub-paise values. A total of 0 paise is exactly 0 (never -0), whatever the sign of
 * the float residue (10 + 20 - 30 lakh gives about 5.55e-17 Cr); when the float sum's sign disagrees with the rounded
 * total, the rounded total is returned; otherwise the float sum is returned unchanged, bit for bit. There is no other
 * tolerance: a real total of one paisa either side stays non-zero.
 */
export function moneyTotal(floatSum: number, partsCr: readonly number[]): number {
  let s = 0;
  let c = 0;
  for (const x of partsCr) {
    const y = x * 1e9;
    const t = s + y;
    c += Math.abs(s) >= Math.abs(y) ? (s - t) + y : (y - t) + s;
    s = t;
  }
  const p = Math.round(s + c);
  if (!Number.isFinite(p)) return floatSum;
  if (p === 0) return 0;
  if (Math.sign(floatSum) !== Math.sign(p)) return p / 1e9;
  return floatSum;
}

/** The present values of a list, in order (the parts of a moneyTotal). */
export const presentValues = (values: readonly Value<number>[]): number[] => {
  const out: number[] = [];
  for (const v of values) if (v.kind === 'value') out.push(v.v);
  return out;
};
