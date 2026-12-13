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
 * A money total in Crore whose parts cancel exactly is zero (W-153; the Moderator's decisions D149 (2), D152 (F2) and
 * D162, which corrects D154 (1), under the owner's delegation of 10 Dec 2026, which he can overturn). `floatSum` is the
 * caller's own sum of `partsCr` (added in its order); `partsCr` are the same values.
 *
 * The parts are summed once more, accurately (Neumaier compensated, in paise: 1 Cr = 1e9 paise). The total is 0 ONLY when
 * that compensated total is float noise: it rounds to 0 paise AND it is no larger than NOISE_BOUND x EPSILON x the sum of
 * the parts' sizes. Bound and reason: each part carries at most three roundings before it is added here (the base file's
 * decimal to binary, the reader's unit to Crore, x 1e9), about 1.5 EPSILON of its size, and the compensated sum adds only
 * a negligible error, so an exact cancellation in the file's own decimals is never larger than 1.5 EPSILON x the sizes;
 * measured on seeded books of 3 to 6,000 holdings (rupee, Lakh and Crore files, 2 and 3 decimals): at most 0.79. The
 * bound is 2. A REAL remainder, however small, is larger than that and is left bit for bit (a remainder of 0.001 rupee
 * stays real up to a sum of sizes of about 2 lakh Crore). 10 + 20 - 30 lakh (float 5.55e-17 Cr) is 0, never -0.
 * When the compensated total is real and the float sum's sign disagrees with it, the compensated total is returned;
 * otherwise the float sum is returned unchanged. Beyond the bound's reach (a sum of sizes above about 1.5e6 Crore, where
 * noise can pass half a paisa) the float sum is returned, as before this rule.
 */
export const NOISE_BOUND = 2;
export function moneyTotal(floatSum: number, partsCr: readonly number[]): number {
  let s = 0;
  let c = 0;
  let size = 0;
  for (const x of partsCr) {
    const y = x * 1e9;
    const t = s + y;
    c += Math.abs(s) >= Math.abs(y) ? (s - t) + y : (y - t) + s;
    s = t;
    size += Math.abs(y);
  }
  const comp = s + c;
  if (!Number.isFinite(comp) || !Number.isFinite(size)) return floatSum;
  if (Math.abs(comp) <= NOISE_BOUND * Number.EPSILON * size) return Math.round(comp) === 0 ? 0 : floatSum;
  if (Math.sign(floatSum) !== Math.sign(comp)) return comp / 1e9;
  return floatSum;
}

/** The present values of a list, in order (the parts of a moneyTotal). */
export const presentValues = (values: readonly Value<number>[]): number[] => {
  const out: number[] = [];
  for (const v of values) if (v.kind === 'value') out.push(v.v);
  return out;
};
