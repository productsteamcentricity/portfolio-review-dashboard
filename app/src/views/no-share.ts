// CR-0052: why a portfolio has no share and no weighted figure. On its own, with nothing computed at the top level: the deck picker reads it,
// and the live page's insight bundle reads the deck picker.

import type { AssetAllocation } from '../model/review.ts';
import { NEGATIVE_TOTAL_NOTE, negativeTotal, ZERO_TOTAL_NOTE, zeroTotal } from './notes.ts';

/** No holding has a value, or the total is zero or below, by the review's own rule and in its words; null: there are shares. */
export function noShareReason(assets: AssetAllocation): string | null {
  const t = { totals: { cmv: assets.total.cmv } };
  if (t.totals.cmv.kind !== 'value') return 'No holding has a value, so there is nothing to weight.';
  return zeroTotal(t) ? ZERO_TOTAL_NOTE : negativeTotal(t) ? NEGATIVE_TOTAL_NOTE : null;
}
