// The holdings of a review that the classifier names "Other, not classified" (A17, plan M2.2; E-15, KI-051; parity ledger
// PL-1 to PL-8). One pure call over the review's holdings: each holding goes through classifyProduct with the same product
// text and instrument name the matcher reads (Holding.product, instrumentName), the category, the "Asset Name" and the ISIN
// the base file gives. Nothing here changes a rule, a word or a table, and nothing is moved: the allocation still groups by
// the base file's own product label (aggregate/allocation.ts); this only REPORTS what the classifier could not name.
//
// Each row carries the reading's own reason (no wording added), its market value and its share of the review's total market
// value: Totals.cmv, the denominator the allocation uses (aggregate/totals.ts pctOf), unrounded. A holding with no market
// value (excluded, OD-8) is listed apart and is in no share, never as 0. The headline share is the unrounded sum of the listed
// market values over the same total. Rows are sorted by market value, largest first; equal values keep file order.

import type { Holding } from '../../model/holding.ts';
import type { Totals } from '../../model/review.ts';
import type { Value } from '../../model/value.ts';
import type { ProductClassRule } from '../match/product-class.ts';
import { STATUS } from '../../model/status.ts';
import { present } from '../value.ts';
import { pctOf } from '../aggregate/totals.ts';
import { classifyProduct, NOT_CLASSIFIED } from './product-class.ts';

export type NotClassifiedRow = {
  holdingId: string;
  /** "Instrument Name" as the base file gives it. */
  name: string;
  /** The product text the holding is grouped under in the allocation (the base file's own label). */
  product: string;
  /** The classifier's own reason. */
  reason: string;
  /** Crore, unrounded; missing for a holding without a market value. */
  cmv: Value<number>;
  /** Percent of Totals.cmv, unrounded; missing when the holding or the total has no value. */
  sharePct: Value<number>;
};

export type NotClassified = {
  /** Holdings with a market value, largest first. */
  rows: NotClassifiedRow[];
  /** Holdings with no market value, in file order. */
  withoutValue: NotClassifiedRow[];
  /** Every holding not classified: rows plus withoutValue. */
  count: number;
  /** The listed market values summed, Crore; missing when none has a value. */
  totalCmv: Value<number>;
  /** That sum over Totals.cmv, percent, unrounded. */
  sharePct: Value<number>;
};

const SUM_METHOD = 'engine: sum of the market values of the holdings the classifier names Other, not classified';
const NO_REASON = 'the classifier gave no reason';

export function notClassifiedOf(holdings: readonly Holding[], rules: readonly ProductClassRule[], totals: Totals): NotClassified {
  const rows: NotClassifiedRow[] = [];
  const withoutValue: NotClassifiedRow[] = [];
  for (const h of holdings) {
    const reading = classifyProduct({
      product: h.product, name: h.instrumentName, category: h.categoryLabel, assetLabel: h.assetLabel, isin: h.isin ?? null,
    }, rules);
    if (reading.label !== NOT_CLASSIFIED) continue;
    const hasValue = h.inclusion.status === 'included' && h.cmv.kind === 'value';
    const row: NotClassifiedRow = {
      holdingId: String(h.id), name: h.instrumentName, product: h.product, reason: reading.reason ?? NO_REASON,
      cmv: h.cmv, sharePct: pctOf(h.cmv, totals.cmv),
    };
    (hasValue ? rows : withoutValue).push(row);
  }
  const value = (r: NotClassifiedRow): number => (r.cmv.kind === 'value' ? r.cmv.v : Number.NEGATIVE_INFINITY);
  rows.sort((a, b) => (value(a) === value(b) ? 0 : value(a) > value(b) ? -1 : 1));
  let sum = 0;
  rows.forEach((r, i) => { sum = i === 0 ? value(r) : sum + value(r); });
  const totalCmv: Value<number> = rows.length === 0
    ? { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'no holding with a market value is not classified', prov: { sources: [], method: SUM_METHOD } }
    : present(sum, 'cr', { sources: [], method: SUM_METHOD });
  return { rows, withoutValue, count: rows.length + withoutValue.length, totalCmv, sharePct: pctOf(totalCmv, totals.cmv) };
}
