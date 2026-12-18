// covers: E-40 E-25 M5b W71 DIV-03
// W-71 item 1: OverlapFund.weightPct, each fund's market value as a percent of the SCOPE's total market value (ScopeBasis.cmv,
// the denominator of every weight of the scope, the same sum as the holdings sheet's Allocation % total for a client). Base: a
// default awaiting the owner (the rule bank's "fund weights" of DIV-03 name none). Known answers by hand, in Crore:
//   scope 200.00: Papa 30.00, Quebec 20.00, Delta (debt, no company list in the matrix) 150.00
//   Papa 30 / 200 = 15.00%, Quebec 20 / 200 = 10.00%; the two together 25.00%
//   Papa held in two lines of 10.00 and 20.00 is one fund of 30.00, 15.00%, the sum of its two Allocation % rows (5.00 + 10.00)
//   a fund of 1 / 3 of a scope of 3.00: 33.333... reads 33.33 (two decimals, judged and printed at that precision)
// A missing, zero or non-finite fund value or scope total gives a missing weight naming the fund, never 0.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { OverlapResult } from '../../../app/src/model/lookthrough.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { computeOverlap, FUND_WEIGHT_BASE_DEFAULT } from '../../../app/src/engine/overlap.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { computeHoldingsSheets } from '../../../app/src/engine/aggregate/holdings-sheet.ts';
import { present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';

const CR = 1e7;
let folio = 0;
const row = (name: string, cr: number, over: Partial<BookRow> = {}): BookRow => bookRow({ name, asset: 'Equity', mv: cr * CR, folio: `W${++folio}`, ...over });
const PAPA = 'Papa Flexi Cap Fund-Reg(G)';
const QUEBEC = 'Quebec Large Cap Fund-Reg(G)';
const DELTA = 'Delta Corporate Bond Fund-Reg(G)';
const settings = { ratingMap: committedRatingMap(), amcCapPct: 20 };
const w = (o: OverlapResult): Array<[string, number | string]> => o.funds.map((f) => [f.label, f.weightPct.kind === 'value' ? f.weightPct.v : `${f.weightPct.status}: ${f.weightPct.reason}`]);
const r2 = (x: number): number => Math.round(x * 100) / 100;

function itemsFor(book: readonly BookRow[]) {
  const review = reviewOf(book);
  const hs = review.holdings.filter((h) => h.inclusion.status === 'included');
  return { review, hs, items: itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, WORLD)] as const))) };
}

describe('W-71 item 1: OverlapFund.weightPct (engine)', () => {
  const book = [row(PAPA, 10), row(QUEBEC, 20), row(PAPA, 20), row(DELTA, 150, { asset: 'Debt' })];
  const lt = lookthroughForReview(reviewOf(book), WORLD, settings);
  const family = lt.scopes.find((s) => s.basis.scope.kind === 'family')!;

  test('known answer: scope 200.00, Papa 30.00 reads 15.00, Quebec 20.00 reads 10.00, together 25.00', () => {
    assert.equal(family.basis.cmv.kind === 'value' && family.basis.cmv.v, 200);
    assert.deepEqual(w(family.overlap), [[PAPA, 15], [QUEBEC, 10]]);
    const f = family.overlap.funds;
    assert.equal(r2((f[0]!.weightPct as { v: number }).v + (f[1]!.weightPct as { v: number }).v), 25);
    assert.equal(f[0]!.weightPct.kind === 'value' && f[0]!.weightPct.unit, 'pct');
    assert.match(f[0]!.weightPct.prov?.method ?? '', /scope's total market value/);
    assert.match(FUND_WEIGHT_BASE_DEFAULT, /percent of the scope's total market value/);
  });

  test('reconciliation: a fund\'s weight is the sum of the holdings sheet\'s Allocation % rows of that scheme (two decimals); the funds never sum above 100', () => {
    const [sheet] = computeHoldingsSheets(reviewOf(book).holdings);
    assert.ok(sheet);
    for (const fund of family.overlap.funds) {
      const rows = sheet.rows.filter((x) => x.level === 'item' && x.label === fund.label);
      assert.ok(rows.length > 0, fund.label);
      const sum = rows.reduce((s, x) => s + (x.allocationPct.kind === 'value' ? x.allocationPct.v : Number.NaN), 0);
      assert.equal(fund.weightPct.kind === 'value' && fund.weightPct.v, r2(sum), fund.label);
    }
    const total = family.overlap.funds.reduce((s, f) => s + (f.weightPct.kind === 'value' ? f.weightPct.v : 0), 0);
    assert.ok(total <= 100, String(total));
  });

  test('a client\'s scope: the client\'s own total (never the family\'s)', () => {
    const b = [row(PAPA, 10, { client: 'Sample Client A' }), row(QUEBEC, 30, { client: 'Sample Client A' }), row(PAPA, 60, { client: 'Sample Client B' })];
    const l = lookthroughForReview(reviewOf(b), WORLD, settings);
    const a = l.scopes.find((s) => s.basis.label === 'Sample Client A')!;
    const fam = l.scopes.find((s) => s.basis.scope.kind === 'family')!;
    assert.deepEqual(w(a.overlap), [[PAPA, 25], [QUEBEC, 75]]);
    assert.deepEqual(w(fam.overlap), [[PAPA, 70], [QUEBEC, 30]]);
  });

  test('two decimals: 1 of 3.00 reads 33.33', () => {
    const { items } = itemsFor([row(PAPA, 1), row(QUEBEC, 1), row(DELTA, 1, { asset: 'Debt' })]);
    assert.deepEqual(w(computeOverlap(items, present(3, 'cr', { sources: [], method: 'by hand' }))), [[PAPA, 33.33], [QUEBEC, 33.33]]);
  });

  test('missing, never 0: a fund value missing names the fund; a scope total missing, zero, negative or not finite; no total passed', () => {
    const { items } = itemsFor([row(PAPA, 30), row(QUEBEC, 20), row(DELTA, 150, { asset: 'Debt' })]);
    const total = (v: number): Value<number> => present(v, 'cr', { sources: [], method: 'by hand' });
    // Quebec's market value missing: its weight is missing with a reason naming it; Papa's stays
    const gap = items.map((x) => (x.h.instrumentName === QUEBEC ? { ...x, h: { ...x.h, cmv: { kind: 'missing' as const, status: STATUS.NOT_AVAILABLE, reason: 'no market value in the base file' } }, cmv: 0 } : x));
    const o = computeOverlap(gap, total(200));
    assert.equal(o.funds[0]!.weightPct.kind === 'value' && o.funds[0]!.weightPct.v, 15);
    const q = o.funds[1]!.weightPct;
    assert.equal(q.kind, 'missing');
    assert.ok(q.kind === 'missing' && q.reason.includes(QUEBEC) && q.reason.includes('no market value in the base file'), JSON.stringify(q));
    for (const [t, want] of [
      [{ kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'no holding has a value' } as Value<number>, /scope's total market value is not available: no holding has a value/],
      [total(0), /scope's total market value is 0/],
      [total(-5), /scope's total market value is negative/],
      [{ kind: 'value', v: Number.POSITIVE_INFINITY, unit: 'cr', prov: { sources: [], method: 'by hand' } } as Value<number>, /not a finite number/],
      [undefined, /was not given to the overlap engine/],
    ] as const) {
      for (const f of computeOverlap(items, t).funds) {
        assert.equal(f.weightPct.kind, 'missing');
        assert.match(f.weightPct.kind === 'missing' ? f.weightPct.reason : '', want);
        assert.ok(f.weightPct.kind === 'missing' && f.weightPct.reason.includes(f.label), f.weightPct.kind === 'missing' ? f.weightPct.reason : '');
      }
    }
    // a fund above the scope's total (only possible with a negative line elsewhere in the scope) is no weight
    const above = computeOverlap(items, total(25)).funds[0]!.weightPct;
    assert.match(above.kind === 'missing' ? above.reason : 'present', /above the scope's total market value/);
  });
});
