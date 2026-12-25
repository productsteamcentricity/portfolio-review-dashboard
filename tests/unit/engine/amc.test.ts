// covers: E-23 KI-004 KI-061 OD-1 OD-32 OD-33 OD-34 M4
// Fund-house concentration: the base of every share is the mutual-fund book. The book below, in Crore, worked out by hand:
//
//   HDFC 3.0 (two spellings), SBI 2.0, Bandhan 1.0 (under its former name IDFC), no house given 0.5 + 0.5, Kotak ETF 1.0,
//   Axis fund of funds 2.0: book 10. Outside: HDFC PMS 4.0, a share of HDFC AMC 1.0, an ICICI AIF 5.0 = 10. Total 20.
//   Shares of the book: HDFC 30, SBI 20, Axis 20, Bandhan 10, Kotak 10, not given 10: above 20 only HDFC.
//   On the total value (KI-004) HDFC would be 15, and with its PMS and share 40: neither is a figure here.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { AmcConcentration } from '../../../app/src/model/lookthrough.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { reviewOf } from '../../helpers/lookthrough-world.ts';
import { AMC_CAP_PCT, amcHouseNames, computeAmc } from '../../../app/src/engine/aggregate/amc.ts';

const CR = 1e7;
let n = 0;
const row = (amc: string, cr: number, over: Partial<BookRow> = {}): BookRow => bookRow({ name: `Made Up Fund ${++n}`, asset: 'Equity', amc, mv: Math.round(cr * CR), folio: `A${n}`, ...over });
const included = (book: BookRow[]) => reviewOf(book).holdings.filter((h) => h.inclusion.status === 'included');
const run = (book: BookRow[], cap = AMC_CAP_PCT): AmcConcentration => { const hs = included(book); return computeAmc(hs, cap, amcHouseNames(hs)); };
const val = (x: { kind: string }): number => { assert.equal(x.kind, 'value', JSON.stringify(x)); return (x as { v: number }).v; };
const close = (a: number, b: number, what = ''): void => assert.ok(Math.abs(a - b) < 1e-9, `${what} ${a} is not ${b}`);
const lines = (a: AmcConcentration): unknown[] => a.houses.map((h) => [h.key, h.name, Number(val(h.cr).toFixed(9)), Number(val(h.pct).toFixed(9)), h.breach]);

const BOOK = (): BookRow[] => [
  row('HDFC', 1), row('SBI Mutual Fund', 2), row('HDFC Mutual Fund', 2), row('IDFC', 1), row('', 0.5), row('N/A', 0.5),
  row('Kotak', 1, { product: 'ETF' }), row('Axis', 2, { product: 'Fund of Funds' }),
  row('HDFC', 4, { product: 'PMS' }), row('HDFC', 1, { product: 'Direct Equity', name: 'HDFC Asset Management Company Ltd.' }), row('ICICI Prudential', 5, { product: 'AIF' }),
];

describe('fund houses', () => {
  test('shares of the mutual-fund book, one line per house, the group\'s PMS and share outside', () => {
    const a = run(BOOK());
    assert.equal(val(a.book), 10);
    assert.equal(a.bookHoldings, 8);
    assert.deepEqual(lines(a), [
      ['hdfc', 'HDFC', 3, 30, true], ['sbi', 'SBI Mutual Fund', 2, 20, false], ['axis', 'Axis', 2, 20, false],
      ['bandhan', 'Bandhan', 1, 10, false], ['kotak', 'Kotak', 1, 10, false],
    ]);
    assert.deepEqual(a.houses.map((h) => h.holdingIds.length), [2, 1, 1, 1, 1]);
    assert.deepEqual(a.breaches, ['hdfc']);
    assert.deepEqual([a.notGiven!.holdingIds.length, val(a.notGiven!.cr), val(a.notGiven!.pct), a.notGiven!.capSafe], [2, 1, 10, false]);
    close(a.houses.reduce((s, h) => s + val(h.pct), 0) + val(a.notGiven!.pct), 100, 'houses and not given');
    /* the book and what is outside it are the scope's total (KI-004: two bases, never mixed) */
    assert.deepEqual([a.outsideBook.holdings, val(a.outsideBook.cmv)], [3, 10]);
    const p = a.houses[0]!.pct;
    assert.ok(p.kind === 'value' && /mutual-fund book, not of its total value/.test(p.prov.method), 'the share says what it is a share of');
  });

  test('the cap is the caller\'s, and the breach is above it at four decimals of a percentage point (release 288\'s rule; CR-0036)', () => {
    assert.deepEqual(run(BOOK(), 30).breaches, []);
    assert.deepEqual(run(BOOK(), 29.99).breaches, ['hdfc']);
    assert.deepEqual(run(BOOK(), 19.9).breaches, ['hdfc', 'sbi', 'axis']);
    assert.equal(run(BOOK(), 30).capPct, 30);
    /* 0.05 of 0.25 is 20% exactly; the machine's quotient is 20.000000000000004 */
    assert.ok((0.05 / (0.05 + 0.18 + 0.02)) * 100 > 20, 'the example meets the rounding');
    assert.deepEqual(run([row('SBI', 0.05), row('HDFC', 0.18), row('Axis', 0.02)]).breaches, ['hdfc']);
    /* 20.0001% is above; 20.00001%, one rupee in a Crore, is on the cap at four decimals and so inside */
    assert.deepEqual(run([row('SBI', 0.200001), row('HDFC', 0.799999)]).breaches, ['hdfc', 'sbi']);
    assert.deepEqual(run([row('SBI', 0.2000001), row('HDFC', 0.7999999)]).breaches, ['hdfc']);
    for (const bad of [0, -5, 100.01, 101, NaN]) assert.throws(() => run(BOOK(), bad), RangeError);
  });

  test('house names: one label kept, several or a former name by the engine\'s list, an unlisted house by value', () => {
    const names = amcHouseNames(included([
      row('SBI Mutual Fund', 1), row('HDFC', 1), row('HDFC AMC', 9), row('IIFL', 1),
      row('Zenith Fund', 1), row('Zenith Mutual Fund', 2), row('Yonder MF', 1), row('Yonder Asset Management', 1),
      row('SBI', 50, { product: 'PMS' }), row('N/A', 1),
    ]));
    assert.deepEqual([...names].sort(), [['360', '360 ONE'], ['hdfc', 'HDFC'], ['sbi', 'SBI Mutual Fund'], ['yonder', 'Yonder Asset Management'], ['zenith', 'Zenith Mutual Fund']]);
  });

  test('no house given: safe only when no house could pass the cap with all of it', () => {
    const even = (blank: number): BookRow[] => [...['SBI', 'HDFC', 'Axis', 'Kotak', 'UTI', 'Tata'].map((a) => row(a, 1.5)), row('', blank)];
    /* 1.5 + 0.375 = 1.875 of 9.375 is 20% exactly; 1.5 + 0.4 = 1.9 of 9.4 is 20.2% */
    assert.equal(run(even(0.375)).notGiven!.capSafe, true);
    assert.equal(run(even(0.4)).notGiven!.capSafe, false);
    assert.deepEqual(run(even(0.4)).breaches, []);
    /* no house named at all: one house could hold the whole book */
    const all = run([row('', 1), row('Others', 1)]);
    assert.deepEqual([all.houses, all.notGiven!.capSafe, val(all.notGiven!.pct)], [[], false, 100]);
    assert.equal(run([row('SBI', 1)]).notGiven, null);
  });

  test('a scope without a mutual fund has no book, and no share of 0', () => {
    const a = run([row('HDFC', 4, { product: 'PMS' })]);
    assert.deepEqual([a.book.kind, a.book.kind === 'missing' && a.book.reason, a.bookHoldings, a.houses, a.notGiven, a.breaches, a.excluded], ['missing', 'the scope holds no mutual fund', 0, [], null, [], []]);
    assert.deepEqual([a.outsideBook.holdings, val(a.outsideBook.cmv)], [1, 4]);
  });

  test("a book worth 0 has no shares; a row of negative value is left out of the book and every share, and listed", () => {
    const zero = run([row('HDFC', 0)]);
    assert.deepEqual([val(zero.book), zero.houses[0]!.pct.kind, zero.houses[0]!.breach, zero.excluded], [0, 'missing', false, []]);
    /* a book worth 0 has no shares, no breach and nothing that is safe */
    const none = run([row('HDFC', 0), row('', 0)]);
    assert.deepEqual([none.houses[0]!.pct.kind, none.houses[0]!.breach, none.notGiven!.pct.kind, none.notGiven!.capSafe], ['missing', false, 'missing', false]);
    /* only rows of negative value: no book, no house, both rows listed */
    const neg06 = run([row('HDFC', -0.6), row('', -0.6)]);
    assert.deepEqual([neg06.book.kind, neg06.bookHoldings, neg06.houses, neg06.notGiven, neg06.breaches, neg06.excluded.length], ['missing', 0, [], null, [], 2]);
    /* HDFC 4, SBI 6, Axis -2: the book is 10, not 8; SBI 60 and HDFC 40, both above 20; Axis has no line and is listed */
    const neg = run([row('HDFC', 4), row('SBI', 6), row('Axis', -2)]);
    assert.deepEqual(lines(neg), [['sbi', 'SBI', 6, 60, true], ['hdfc', 'HDFC', 4, 40, true]]);
    assert.equal(val(neg.book), 10);
    assert.equal(neg.bookHoldings, 2);
    assert.deepEqual(neg.excluded.map((e) => [e.code, e.reason, val(e.cmv)]), [['value-not-positive', 'The market value is zero or negative', -2]]);
    for (const h of neg.houses) assert.ok(val(h.pct) >= 0 && val(h.pct) <= 100);
    /* no house given, 1 and -1, beside six houses of 1.5: the -1 is left out, so the book is 10 and "not given" is 1 of 10,
       10%; a house could hold the 1 alone, 1.5 + 1 = 2.5 of 10 is 25%, so not safe */
    const blanks = run([...['SBI', 'HDFC', 'Axis', 'Kotak', 'UTI', 'Tata'].map((a) => row(a, 1.5)), row('', 1), row('', -1)]);
    assert.deepEqual([val(blanks.book), blanks.notGiven!.holdingIds.length, val(blanks.notGiven!.cr), val(blanks.notGiven!.pct), blanks.notGiven!.capSafe, blanks.excluded.length], [10, 1, 1, 10, false, 1]);
  });

  test("the cap test is the family's only: without a cap, the shares and no breach, no breaches list and no capSafe", () => {
    const hs = included([...BOOK(), row('', 0.2)]);
    const a = computeAmc(hs, null, amcHouseNames(hs));
    assert.deepEqual([a.capPct, a.breaches, a.notGiven!.capSafe], [null, null, null]);
    assert.ok(a.houses.every((h) => h.breach === null));
    assert.deepEqual(a.houses.map((h) => [h.key, Number(val(h.pct).toFixed(9))]), computeAmc(hs, AMC_CAP_PCT, amcHouseNames(hs)).houses.map((h) => [h.key, Number(val(h.pct).toFixed(9))]));
  });

  test('a cap of exactly 100 is allowed, and no house is above it', () => {
    assert.deepEqual([run(BOOK(), 100).capPct, run(BOOK(), 100).breaches], [100, []]);
    const one = run([row('HDFC', 1)], 100);
    assert.deepEqual([val(one.houses[0]!.pct), one.houses[0]!.breach, one.breaches], [100, false, []]);
  });

  test('an excluded holding names no house and changes no name', () => {
    const hs = reviewOf([row('Zenith Fund', 1), row('Zenith Mutual Fund', 9), row('Yonder MF', 3)]).holdings;
    const out = hs.map((h, i) => (i === 0 ? h : { ...h, inclusion: { status: 'excluded' as const, reasons: ['no-market-value' as const] } }));
    assert.deepEqual([...amcHouseNames(out)], [['zenith', 'Zenith Fund']]);
  });
});

