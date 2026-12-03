// covers: E-23 U-21 OD-1 OD-33 OD-34 KI-004 M4
// The fund-house view-model (views/amc.ts) on the engine's concentration of a synthetic book. By hand, in Crore:
//
//   HDFC 2.5 (two rows 1.5 + 1.0), SBI 2.0, Axis 1.9, Kotak 1.9, Bandhan 1.2, no house given 0.5: book 10.0
//   Shares of the book: 25.00, 20.00, 19.00, 19.00, 12.00 and 5.00 not given; 25 is above the 20% cap, 20 is not above it.
//   Outside the book (PMS 4.0, a share 1.0) is 5.0 and in no share. A negative mutual-fund row of -0.5 is left out and listed.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { AmcConcentration } from '../../../app/src/model/lookthrough.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { reviewOf } from '../../helpers/lookthrough-world.ts';
import { AMC_CAP_PCT, amcHouseNames, computeAmc } from '../../../app/src/engine/aggregate/amc.ts';
import { AMC_NOT_GIVEN_LABEL, amcBookSentence, buildAmcVM } from '../../../app/src/views/amc.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';

const CR = 1e7;
let n = 0;
const row = (amc: string, cr: number, over: Partial<BookRow> = {}): BookRow => bookRow({ name: `Made Up Fund ${++n}`, asset: 'Equity', amc, mv: Math.round(cr * CR), folio: `A${n}`, ...over });

const BOOK = (): BookRow[] => [
  row('HDFC', 1.5), row('HDFC Mutual Fund', 1), row('SBI Mutual Fund', 2), row('Axis', 1.9), row('Kotak', 1.9), row('Bandhan', 1.2), row('', 0.5),
  row('HDFC', 4, { product: 'PMS' }), row('HDFC', 1, { product: 'Direct Equity', name: 'HDFC Asset Management Company Ltd.' }),
];

function run(book: BookRow[], cap: number | null) {
  const hs = reviewOf(book).holdings.filter((h) => h.inclusion.status === 'included');
  const amc: AmcConcentration = computeAmc(hs, cap, amcHouseNames(hs));
  return { hs, amc, vm: buildAmcVM({ amc, holdings: hs }) };
}
const shares = (vm: ReturnType<typeof buildAmcVM>) => vm.rows.map((r) => [r.name, r.cr.display.text, r.pct.display.text, r.capStatus]);

describe('fund-house view-model', () => {
  test('known answers: 25.00 above the cap, 20.00 not above it, 5.00 on its own line, shares of the book', () => {
    const { vm } = run(BOOK(), AMC_CAP_PCT);
    assert.deepEqual(shares(vm), [
      ['HDFC', '2.50', '25.00%', 'above'], ['SBI Mutual Fund', '2.00', '20.00%', 'within'], ['Axis', '1.90', '19.00%', 'within'],
      ['Kotak', '1.90', '19.00%', 'within'], ['Bandhan', '1.20', '12.00%', 'within'], [AMC_NOT_GIVEN_LABEL, '0.50', '5.00%', null],
    ]);
    assert.deepEqual(vm.rows.map((r) => r.kind), ['house', 'house', 'house', 'house', 'house', 'not-given']);
    assert.deepEqual(vm.rows.map((r) => r.capText), ['Above the cap', 'Within the cap', 'Within the cap', 'Within the cap', 'Within the cap', null]);
    assert.deepEqual([vm.book.display.text, vm.bookHoldings, amcBookSentence(vm)], ['10.00', 7, '7 mutual-fund holdings in the book']);
    assert.deepEqual([vm.cap.tested, vm.cap.text, vm.breachNames], [true, '20.00%', ['HDFC']]);
    assert.equal(vm.capSentence, 'Above the 20.00% cap: HDFC.');
    assert.deepEqual([vm.outsideBook.holdingCount, vm.outsideBook.cmv.display.text], [2, '5.00']);
    assert.ok(vm.notes.some((x) => x.id === 'outside-book'));
    assert.ok(vm.notes.some((x) => x.id === 'book-def' && /not of the total value/.test(x.text)));
    assert.ok(vm.rows.at(-1)!.pct.notes.includes('not-given-unsafe'), '0.5 on the largest house: 3.0 of 10 is above 20%');
  });

  test('the figures carry the engine value unrounded; every key is unique; no sentence holds an en or em dash', () => {
    const { vm, amc } = run(BOOK(), AMC_CAP_PCT);
    const pct = vm.rows[0]!.pct;
    assert.deepEqual([pct.value.kind === 'value' && pct.value.v, pct.value.kind === 'value' && pct.value.unit], [25, 'pct']);
    assert.equal(vm.rows[0]!.pct.value, amc.houses[0]!.pct);
    const keys = vm.rows.flatMap((r) => [r.cr.key, r.pct.key]).concat(vm.book.key, vm.outsideBook.cmv.key);
    assert.equal(new Set(keys).size, keys.length);
    for (const t of [...vm.notes.map((x) => x.text), vm.capSentence]) assert.ok(!/[–—]/.test(t), t);
  });

  test('a client or advisor scope: the cap fields are null, the shares show, no breach is shown', () => {
    const { vm, amc } = run(BOOK(), null);
    assert.deepEqual([amc.capPct, amc.breaches, amc.houses.some((h) => h.breach !== null)], [null, null, false]);
    assert.deepEqual(shares(vm), [
      ['HDFC', '2.50', '25.00%', null], ['SBI Mutual Fund', '2.00', '20.00%', null], ['Axis', '1.90', '19.00%', null],
      ['Kotak', '1.90', '19.00%', null], ['Bandhan', '1.20', '12.00%', null], [AMC_NOT_GIVEN_LABEL, '0.50', '5.00%', null],
    ]);
    assert.ok(vm.rows.every((r) => r.capText === null));
    assert.deepEqual([vm.cap.tested, vm.cap.pct, vm.cap.text, vm.breachNames], [false, null, null, null]);
    assert.equal(vm.capSentence, 'The fund-house cap is tested on the family only: this scope shows shares with no cap test.');
    assert.ok(!vm.notes.some((x) => x.id === 'not-given-safe' || x.id === 'not-given-unsafe'), 'no capSafe without a cap test');
    assert.ok(!/above|within/i.test(vm.rows.map((r) => r.capText ?? '').join(' ')));
  });

  test('a mutual-fund row of negative value is listed, with its reason, and is in no share', () => {
    const base = run(BOOK(), AMC_CAP_PCT).vm;
    const { vm, amc, hs } = run([...BOOK(), row('SBI Mutual Fund', -0.5, { name: 'Negative Test Fund' })], AMC_CAP_PCT);
    assert.deepEqual(shares(vm), shares(base), 'every share is as without the row');
    assert.equal(vm.book.display.text, '10.00');
    assert.deepEqual(vm.excluded.map((e) => [e.label, e.cmv.display.text, e.reason]), [['Negative Test Fund', '-0.50', amc.excluded[0]!.reason]]);
    assert.equal(vm.excluded[0]!.holdingId, hs.find((h) => h.instrumentName === 'Negative Test Fund')!.id);
    assert.equal(vm.excluded[0]!.cmv.display.negative, true);
    assert.ok(vm.excluded[0]!.cmv.notes.includes('excluded-negative'));
    assert.match(vm.notes.find((x) => x.id === 'excluded-negative')!.text, /left out of the book and of every share/);
    assert.equal(vm.bookHoldings, base.bookHoldings);
  });

  test('no mutual fund: the book is a dash with its note, there is no share, and nothing reads 0', () => {
    const { vm } = run([row('HDFC', 4, { product: 'PMS' })], AMC_CAP_PCT);
    assert.equal(vm.book.display.text, MISSING_MARKER);
    assert.ok(vm.book.notes.length > 0);
    assert.deepEqual(vm.rows, []);
    /* W-23 (V-04 finding 4): no test ran, and the sentence says so */
    assert.equal(vm.capSentence, 'The fund-house cap could not be tested: the mutual-fund book of this scope has no positive value.');
    assert.equal(vm.total, null);
    assert.equal(vm.outsideBook.cmv.display.text, '4.00');
  });

  test('a book of one house reads 100.00% and a lower cap flags it', () => {
    const { vm } = run([row('SBI Mutual Fund', 3)], 19.9);
    assert.deepEqual(shares(vm), [['SBI Mutual Fund', '3.00', '100.00%', 'above']]);
    assert.equal(vm.capSentence, 'Above the 19.90% cap: SBI Mutual Fund.');
  });
});
