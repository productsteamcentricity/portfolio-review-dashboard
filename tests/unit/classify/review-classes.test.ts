// covers: E-15 KI-051 KI-132 M2.2 A17
// notClassifiedOf (engine/classify/review-classes.ts): every holding the classifier names "Other, not classified", with the
// reading's own reason, its market value and its share of the review's total market value (the allocation's denominator,
// Totals.cmv, unrounded). Known answers by hand, Crore: a 100 Cr book of 5 holdings' worth: structured product 5, an unknown
// product text 3, funds 92. Not classified: 2 holdings, 8 Cr, 8% of 100 (5%, 3%).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookHoldings, bookRow } from '../../helpers/lookthrough.ts';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { classifyProduct, NOT_CLASSIFIED } from '../../../app/src/engine/classify/product-class.ts';
import { notClassifiedOf } from '../../../app/src/engine/classify/review-classes.ts';
import { computeTotals } from '../../../app/src/engine/aggregate/totals.ts';
import { computeAssetAllocation } from '../../../app/src/engine/aggregate/allocation.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import type { BookRow } from '../../fixtures/make-books.ts';

const RULES = parseProductClassRules(JSON.parse(readFileSync('data/refdata/PRODUCT_CLASS_RULES.json', 'utf8')));
const xlsx = loadSheetJS();
const CR = 1e7;
const book = (): BookRow[] => [
  bookRow({ name: 'Made Up Note 1', asset: 'Debt', product: 'Structured Product', mv: 5 * CR, folio: 'N1' }),
  bookRow({ name: 'Made Up Wrapper 2', asset: 'Debt', product: 'Mystery Wrapper', mv: 3 * CR, folio: 'N2' }),
  bookRow({ name: 'Made Up Fund 3', asset: 'Equity', product: 'Mutual Funds', mv: 92 * CR, folio: 'F3' }),
];
const holdings = () => bookHoldings(xlsx, book());

describe('notClassifiedOf', () => {
  test('2 holdings of 5 and 3 Cr in a 100 Cr review: 8%, largest first, each with the reading\'s own reason', () => {
    const hs = holdings();
    const totals = computeTotals(hs);
    const r = notClassifiedOf(hs, RULES, totals);
    assert.equal(r.rows.length, 2);
    assert.deepEqual(r.rows.map((x) => x.name), ['Made Up Note 1', 'Made Up Wrapper 2']);
    const first = r.rows[0]!;
    const second = r.rows[1]!;
    assert.ok(first.cmv.kind === 'value' && Math.abs(first.cmv.v - 5) < 1e-9);
    assert.ok(first.sharePct.kind === 'value' && Math.abs(first.sharePct.v - 5) < 1e-9);
    assert.ok(second.sharePct.kind === 'value' && Math.abs(second.sharePct.v - 3) < 1e-9);
    assert.ok(r.totalCmv.kind === 'value' && Math.abs(r.totalCmv.v - 8) < 1e-9);
    assert.ok(r.sharePct.kind === 'value' && Math.abs(r.sharePct.v - 8) < 1e-9);
    assert.deepEqual(r.withoutValue, []);
    assert.equal(r.count, 2);
    // PL-3: a structured product has no owner label; the reading's own words, nothing added.
    const reading = classifyProduct({ product: 'Structured Product', name: 'Made Up Note 1', category: '', assetLabel: 'Debt' }, RULES);
    assert.equal(reading.label, NOT_CLASSIFIED);
    assert.equal(first.reason, reading.reason);
    assert.match(first.reason, /structured/i);
    assert.match(second.reason, /^no rule or fund word matches "Mystery Wrapper"$/);
  });

  test('the share is over Totals.cmv, the allocation\'s own denominator, never a second total', () => {
    const hs = holdings();
    const totals = computeTotals(hs);
    const alloc = computeAssetAllocation(hs, totals);
    const r = notClassifiedOf(hs, RULES, totals);
    // the allocation's Debt block holds both holdings under the base file's own product labels
    const debt = alloc.assets.find((a) => a.asset === 'Debt')!;
    assert.deepEqual(debt.products.map((p) => p.label).sort(), ['Mystery Wrapper', 'Structured Product']);
    const line = debt.products.find((p) => p.label === 'Structured Product')!;
    assert.ok(line.pct.kind === 'value' && r.rows[0]!.sharePct.kind === 'value' && Math.abs(line.pct.v - r.rows[0]!.sharePct.v) < 1e-12);
  });

  test('a book where every holding is classified gives none', () => {
    const hs = bookHoldings(xlsx, [bookRow({ name: 'Made Up Fund 1', asset: 'Equity', mv: 10 * CR, folio: 'F1' })]);
    const r = notClassifiedOf(hs, RULES, computeTotals(hs));
    assert.equal(r.count, 0);
    assert.deepEqual(r.rows, []);
  });

  test('every holding listed or not agrees with classifyProduct called directly (W-61b 4)', () => {
    const rows: BookRow[] = [
      bookRow({ name: 'Gossip Ventures', asset: 'Equity', product: 'Stock', mv: 1 * CR, folio: 'G1' }),
      bookRow({ name: 'Made Up Note 1', asset: 'Debt', product: 'Structured Product', mv: 1 * CR, folio: 'G2' }),
      bookRow({ name: 'Made Up Wrapper 2', asset: 'Debt', product: 'Mystery Wrapper', mv: 1 * CR, folio: 'G3' }),
      bookRow({ name: 'Made Up Fund 4', asset: 'Equity', mv: 7 * CR, folio: 'G4' }),
    ];
    const hs = bookHoldings(xlsx, rows);
    const r = notClassifiedOf(hs, RULES, computeTotals(hs));
    for (const h of hs) {
      const reading = classifyProduct({ product: h.product, name: h.instrumentName, category: h.categoryLabel, assetLabel: h.assetLabel, isin: h.isin ?? null }, RULES);
      const listed = [...r.rows, ...r.withoutValue].find((x) => x.holdingId === String(h.id));
      if (reading.label === NOT_CLASSIFIED) assert.equal(listed?.reason, reading.reason, h.instrumentName);
      else assert.equal(listed, undefined, h.instrumentName);
    }
    // two of the four are not classified whatever the reading of "Gossip Ventures" (PL-1, PL-8), which this test does not decide
    assert.ok(r.count >= 2 && r.count <= 3);
  });

  test('a holding with no market value is listed apart, never as 0%', () => {
    const rows = [...book(), bookRow({ name: 'Made Up Note 4', asset: 'Debt', product: 'Structured Product', mv: 0, folio: 'N4' })];
    // an empty market value cell: the reader leaves it missing and excludes the holding (OD-8)
    const hs = bookHoldings(xlsx, rows).map((h) => (h.instrumentName === 'Made Up Note 4'
      ? { ...h, cmv: { kind: 'missing' as const, status: STATUS.NOT_AVAILABLE, reason: 'blank' }, inclusion: { status: 'excluded' as const, reasons: ['no-market-value' as const] } }
      : h));
    const r = notClassifiedOf(hs, RULES, computeTotals(hs));
    assert.equal(r.rows.length, 2);
    assert.equal(r.withoutValue.length, 1);
    assert.equal(r.withoutValue[0]!.name, 'Made Up Note 4');
    assert.equal(r.count, 3);
    assert.ok(r.sharePct.kind === 'value' && Math.abs(r.sharePct.v - 8) < 1e-9, 'the share counts only the holdings that have a value');
  });

  test('a review with no total market value: the share is missing with its reason, never 0', () => {
    const hs = holdings();
    const totals = computeTotals(hs);
    const r = notClassifiedOf(hs, RULES, { ...totals, cmv: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'test' } });
    assert.equal(r.sharePct.kind, 'missing');
    assert.equal(r.rows[0]!.sharePct.kind, 'missing');
  });
});
