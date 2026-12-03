// covers: E-23 E-34 E-36 E-40 U-25 U-58 AC-02 OD-8 KI-061 Q-57 M4
// The look-through, the overlap and the fund houses of each scope, re-based to it. The book, in Crore, on the world of
// tests/helpers/lookthrough-world.ts (Papa 100% large cap; Quebec half large, half mid; Hotel 60% equity, 40% debt):
//
//   1 Papa     1.0  client A  North  HDFC               5 Delta (debt)     3.0  client A  South  SBI
//   2 Quebec   2.0  client B  North  HDFC Mutual Fund   6 HDFC Bank share  0.5  client A  North  (no mutual fund)
//   3 Papa     1.0  client B  none   HDFC Mutual Fund   7 fund of funds    0.5  client A  North  Axis (no look-through)
//   4 Hotel    1.0  none      South  ICICI              8 no market value  -    client C  East   (excluded)
//
//                 value  equity                       equity data of    debt               mutual-fund book
//   Family         9.0   1 + 2 + 1 + 0.6 + 0.5 = 5.1  5.5 of 6.0        3 + 0.4 = 3.4      8.5
//   Client A       5.0   1 + 0.5 = 1.5                1.5 of 2.0        3.0                4.5
//   Client B       3.0   2 + 1 = 3.0                  all               none               3.0
//   Client C       none (its only holding has no market value)
//   no client      1.0   0.6                                            0.4
//   North          4.0   1 + 2 + 0.5 = 3.5            3.5 of 4.0        none               3.5
//   South          4.0   0.6                          all               3.4                4.0
//   East           none
//   no distributor 1.0   1.0                                            0
//   HDFC Bank, Crore: Papa 30%, Quebec 10%, Hotel 25%, the share whole
//     family 0.3 + 0.2 + 0.3 + 0.25 + 0.5 = 1.55; A 0.8; B 0.5; no client 0.25; North 1.0; South 0.25; no distributor 0.3

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import { bookHoldings, bookRow, committedLookthroughContext, committedRatingMap, sweepBook } from '../../helpers/lookthrough.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { lookthroughForReview, scopeLookthrough, shareLookthrough } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';

const CR = 1e7;
const PAPA = 'Papa Flexi Cap Fund-Reg(G)';
const QUEBEC = 'Quebec Large Cap Fund-Reg(G)';
const HOTEL = 'Hotel Aggressive Hybrid Fund-Reg(G)';
let folio = 0;
const row = (name: string, cr: number | null, client: string, dist: string, amc: string, over: Partial<BookRow> = {}): BookRow =>
  bookRow({ name, asset: 'Equity', client, dist, amc, folio: `S${++folio}`, ...over, mv: (cr === null ? null : cr * CR) as number });
const A = 'Sample Client A';
const B = 'Sample Client B';
const BOOK = [
  row(PAPA, 1, A, 'North', 'HDFC'), row(QUEBEC, 2, B, 'North', 'HDFC Mutual Fund'), row(PAPA, 1, B, '', 'HDFC Mutual Fund'),
  row(HOTEL, 1, '', 'South', 'ICICI', { asset: 'Hybrid' }), row('Delta Corporate Bond Fund-Reg(G)', 3, A, 'South', 'SBI', { asset: 'Debt' }),
  row('HDFC Bank', 0.5, A, 'North', '', { product: 'Direct Equity' }), row('Tango Overseas Fund of Fund', 0.5, A, 'North', 'Axis', { cat: 'FoF' }),
  row(QUEBEC, null, 'Sample Client C', 'East', 'HDFC'),
];
const review = reviewOf(BOOK);
const settings = { ratingMap: committedRatingMap(), amcCapPct: 20 };
const r = lookthroughForReview(review, WORLD, settings);
const scope = (label: string): ScopeLookthrough => r.scopes.find((s) => s.basis.label === label)!;
const val = (x: { kind: string }): number => { assert.equal(x.kind, 'value', JSON.stringify(x)); return (x as { v: number }).v; };
const num = (x: { kind: string; v?: unknown }): number => (x.kind === 'value' ? (x.v as number) : 0);
const close = (a: number, b: number, what = ''): void => assert.ok(Math.abs(a - b) < 1e-9, `${what} ${a} is not ${b}`);
const line = (s: ScopeLookthrough, key: string) => s.equity.companies.lines.find((l) => l.key === key)!;
const HDFC_BANK = 'isin:INE040A01034';

describe('look-through per scope', () => {
  test('the family, each client, each distributor, in the order of the returns engine', () => {
    assert.deepEqual(r.scopes.map((s) => [s.basis.scope.kind, s.basis.label]), [
      ['family', 'Family'], ['client', A], ['client', B], ['client', 'Sample Client C'], ['advisor', 'North'], ['advisor', 'South'], ['advisor', 'East'],
    ]);
    const included = review.holdings.filter((h) => h.inclusion.status === 'included').map((h) => h.id);
    assert.equal(included.length, 7);
    assert.deepEqual(r.holdings.map((h) => h.holdingId), included, 'one record per included holding, in review order');
    assert.deepEqual(scope('Family').basis.holdingIds, included);
  });

  test('exposure and coverage of each scope', () => {
    const want: Array<[string, number, number, number | null, number | null]> = [
      ['Family', 9, 5.1, 5.5 / 6, 3.4], [A, 5, 1.5, 0.75, 3], [B, 3, 3, 1, null], ['North', 4, 3.5, 0.875, null], ['South', 4, 0.6, 1, 3.4],
    ];
    for (const [label, cmv, equity, share, debt] of want) {
      const s = scope(label);
      close(val(s.basis.cmv), cmv, label);
      close(val(s.equity.exposure), equity, label);
      close(val(s.equity.coverage.share), share!, label);
      close(val(s.equity.effective.gross.pctOfCmv), (equity / cmv) * 100, label);
      if (debt === null) assert.equal(s.debt.exposure.kind, 'missing', label);
      else close(val(s.debt.exposure), debt, label);
    }
    const g = scope(A).equity.effective.gross.pctOfCmv;
    assert.ok(g.kind === 'value' && g.coverage === 0.75, 'a partial figure carries its coverage');
  });

  test('percentages are shares of the scope\'s own exposure', () => {
    const pct = (label: string, key: string): number => val(scope(label).equity.marketCap.lines.find((l) => l.key === key)!.pct);
    /* large cap: family 1 + 1 + 1 + 0.6 + 0.5 = 4.1 of 5.1; B 1 + 1 = 2 of 3 */
    close(pct('Family', 'Large Cap'), (4.1 / 5.1) * 100);
    close(pct(A, 'Large Cap'), 100);
    close(pct(B, 'Large Cap'), 66.66666666666667);
    close(pct(B, 'Mid Cap'), 33.333333333333336);
    for (const [label, cr, exposure] of [['Family', 1.55, 5.1], [A, 0.8, 1.5], [B, 0.5, 3], ['North', 1, 3.5], ['South', 0.25, 0.6]] as const) {
      close(val(line(scope(label), HDFC_BANK).cr), cr, label);
      close(val(line(scope(label), HDFC_BANK).pct), (cr / exposure) * 100, label);
    }
    for (const s of r.scopes) {
      for (const series of [s.equity.marketCap, s.equity.sectors, s.equity.companies, s.debt.ratings, s.debt.sectors, s.debt.issuers, s.debt.ratingGroups]) {
        if (series.lines.length > 0) close(series.lines.reduce((t, l) => t + val(l.pct), 0), 100, `${s.basis.label} ${series.dimension}`);
      }
    }
    /* client A's debt is Delta alone (AAA 60); South adds Hotel's 0.4 of sovereign paper: 1.8 of 3.4 */
    const aaa = (label: string): number => val(scope(label).debt.ratings.lines.find((l) => l.key === 'AAA')!.pct);
    close(aaa(A), 60);
    close(aaa('South'), (1.8 / 3.4) * 100);
    /* Delta is the only pure debt fund: yield 7, duration 3 in client A's scope; none in client B's */
    assert.deepEqual([val(scope(A).debt.ytm.value), val(scope(A).debt.modifiedDuration.value), scope(B).debt.ytm.value.kind], [7, 3, 'missing']);
  });

  test('overlap in the scope\'s own funds; a fund has the same identity and figure in every scope', () => {
    const o = (label: string) => { const x = scope(label).overlap; return [x.funds.map((f) => f.sourceKey), x.pairs.map((p) => [p.a, p.b, val(p.pct)]), x.unavailable?.status ?? null]; };
    assert.deepEqual(o('Family'), [[PAPA, QUEBEC, HOTEL], [[0, 1, 30], [0, 2, 25], [1, 2, 10]], null]);
    assert.deepEqual(o(B), [[QUEBEC, PAPA], [[0, 1, 30]], null]);
    assert.deepEqual(o('North'), [[PAPA, QUEBEC], [[0, 1, 30]], null]);
    /* client A holds Papa and a fund of funds without data: a pair that is not known, not a pair at 0 */
    assert.deepEqual(o(A), [[PAPA], [], 'NOT AVAILABLE IN SUPPLIED DATA']);
    assert.deepEqual(o('South'), [[HOTEL], [], 'NOT APPLICABLE']);
    const papa = (label: string) => scope(label).overlap.funds.find((f) => f.sourceKey === PAPA)!;
    assert.deepEqual([val(papa('Family').cmv), val(papa(A).cmv), papa('Family').clientIds.length, papa(A).clientIds.length], [2, 1, 2, 1]);
  });

  test('fund houses: shares of the scope\'s own mutual-fund book, one name for a house in every scope', () => {
    const a = (label: string) => { const x = scope(label).amc; return [val(x.book), x.houses.map((h) => [h.name, Number(val(h.pct).toFixed(6)), h.breach]), val(x.outsideBook.cmv)]; };
    assert.deepEqual(a('Family'), [8.5, [['HDFC', 47.058824, true], ['SBI', 35.294118, true], ['ICICI Prudential', 11.764706, false], ['Axis', 5.882353, false]], 0.5]);
    /* the cap is tested on the family only (the owner's ruling of 3 Dec 2026): a client's book has shares and no breach */
    assert.deepEqual(a(A), [4.5, [['SBI', 66.666667, null], ['HDFC', 22.222222, null], ['Axis', 11.111111, null]], 0.5]);
    assert.deepEqual(a(B), [3, [['HDFC', 100, null]], 0], 'client B\'s file label is "HDFC Mutual Fund"');
    for (const s of r.scopes) assert.deepEqual([s.amc.capPct, s.amc.breaches], s.basis.scope.kind === 'family' ? [20, ['hdfc', 'sbi']] : [null, null], s.basis.label);
    for (const s of r.scopes) if (s.amc.book.kind === 'value') close(num(s.amc.book) + num(s.amc.outsideBook.cmv), num(s.basis.cmv), s.basis.label);
  });

  test('the scopes of a kind and the unassigned holdings are the family, figure by figure', () => {
    assert.deepEqual([r.unassigned.client.holdingIds, r.unassigned.advisor.holdingIds], [[review.holdings[3]!.id], [review.holdings[2]!.id]]);
    const family = scope('Family');
    for (const kind of ['client', 'advisor'] as const) {
      const scopes = r.scopes.filter((s) => s.basis.scope.kind === kind);
      const left = r.unassigned[kind];
      assert.deepEqual([...scopes.flatMap((s) => s.basis.holdingIds), ...left.holdingIds].sort(), [...family.basis.holdingIds].sort(), kind);
      const total = (f: (s: ScopeLookthrough) => { kind: string; v?: unknown }): number => scopes.reduce((t, s) => t + num(f(s)), 0);
      close(total((s) => s.basis.cmv) + val(left.cmv), 9, kind);
      /* equity, debt, HDFC Bank and the mutual-fund book of what is left, from the table above */
      const [equity, debt, hdfc] = kind === 'client' ? [0.6, 0.4, 0.25] : [1, 0, 0.3];
      close(total((s) => s.equity.exposure) + equity, 5.1, kind);
      close(total((s) => s.debt.exposure) + debt, 3.4, kind);
      close(total((s) => line(s, HDFC_BANK)?.cr ?? { kind: 'missing' }) + hdfc, 1.55, kind);
      close(total((s) => s.amc.book) + 1, 8.5, kind);
    }
  });

  test('a scope without an included holding has missing figures with the reason, and no 0', () => {
    for (const label of ['Sample Client C', 'East']) {
      const { basis, ...results } = scope(label);
      assert.deepEqual(basis.holdingIds, []);
      const kinds = new Set<string>();
      const walk = (x: unknown): void => {
        if (x === null || typeof x !== 'object') return;
        const k = (x as { kind?: string }).kind;
        if (k === 'value' || k === 'missing') { kinds.add(k); assert.equal((x as { reason?: string }).reason, 'the scope has no included holding'); return; }
        Object.values(x).forEach(walk);
      };
      walk(results);
      assert.deepEqual([...kinds], ['missing'], label);
      assert.deepEqual([results.equity.companies.lines, results.debt.issuers.lines, results.overlap.funds, results.amc.houses], [[], [], [], []]);
    }
  });

  test('a scope of two clients is computed on both together, and the records are worked out once', () => {
    const s = shareLookthrough(review, WORLD, settings);
    const both = scopeLookthrough({ kind: 'client', clientIds: [review.clients[1]!.id, review.clients[0]!.id] }, s);
    close(val(both.equity.exposure), 4.5);
    close(val(line(both, HDFC_BANK).cr), 1.3);
    assert.deepEqual(both.overlap.funds.map((f) => f.sourceKey), [PAPA, QUEBEC], 'in review order, whatever the order of the ids');
    assert.throws(() => scopeLookthrough({ kind: 'client', clientIds: [] }, s), RangeError);
    const again = lookthroughForReview(review, WORLD, settings);
    assert.deepEqual(again, r, 'the same review gives the same result');
  });

  test('a book without client and distributor names: the family alone, everything unassigned', () => {
    const one = lookthroughForReview(reviewOf([row(PAPA, 1, '', '', 'HDFC')]), WORLD, settings);
    assert.deepEqual(one.scopes.map((s) => s.basis.key), ['family']);
    assert.deepEqual([one.unassigned.client.holdingIds.length, val(one.unassigned.client.cmv), val(one.unassigned.advisor.cmv)], [1, 1, 1]);
  });

  test('on about 280 real schemes, three clients and two distributors, every sector, company, rating and house adds up to the family', () => {
    const xlsx = loadSheetJS();
    const book = sweepBook();
    const loaded = loadBaseFile(bookBytes(xlsx, book), 'book.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
    assert.ok(isLoaded(loaded));
    const big = lookthroughForReview({ ...loaded.base, holdings: bookHoldings(xlsx, book) }, committedLookthroughContext(), settings);
    assert.deepEqual(big.scopes.map((s) => s.basis.scope.kind), ['family', 'client', 'client', 'client', 'advisor', 'advisor']);
    assert.deepEqual([big.unassigned.client.holdingIds, big.unassigned.advisor.holdingIds], [[], []]);
    const amounts = (s: ScopeLookthrough): Map<string, number> => new Map([
      ...[s.equity.marketCap, s.equity.sectors, s.equity.companies, s.debt.ratings, s.debt.ratingGroups, s.debt.sectors, s.debt.issuers]
        .flatMap((x) => x.lines.map((l) => [`${x.dimension} ${l.key}`, val(l.cr)] as const)),
      ...[...s.debt.buckets.buckets, ...s.debt.buckets.beside].map((b) => [`bucket ${b.id}`, val(b.cr)] as const),
      ...s.amc.houses.map((h) => [`house ${h.key}`, val(h.cr)] as const),
      ['not given', num(s.amc.notGiven?.cr ?? { kind: 'missing' })], ['equity covered', val(s.equity.coverage.coveredCr)], ['equity eligible', val(s.equity.coverage.eligibleCr)],
    ]);
    const family = amounts(big.scopes[0]!);
    assert.ok(family.size > 1000, `${family.size} lines`);
    for (const kind of ['client', 'advisor'] as const) {
      const sum = new Map<string, number>();
      for (const s of big.scopes.filter((x) => x.basis.scope.kind === kind)) for (const [k, x] of amounts(s)) sum.set(k, (sum.get(k) ?? 0) + x);
      for (const [k, x] of family) close(sum.get(k) ?? 0, x, `${kind} ${k}`);
    }
    /* the same pair of funds has the same figure wherever both are held */
    const pairs = (s: ScopeLookthrough): Map<string, number> => new Map(s.overlap.pairs.map((p) => [[s.overlap.funds[p.a]!.sourceKey, s.overlap.funds[p.b]!.sourceKey].sort().join('|'), val(p.pct)]));
    const all = pairs(big.scopes[0]!);
    let n = 0;
    for (const s of big.scopes.slice(1)) for (const [k, x] of pairs(s)) { assert.equal(x, all.get(k), k); n++; }
    assert.ok(n > 10000, `${n} pairs`);
  });
});
