// covers: E-40 KI-030 KI-041 KI-343 KI-348 U-26 M4
// The overlap of two funds is the sum over common companies of the smaller weight, each as the source reports it in the
// whole fund. The expected figures are worked out by hand from the weights in tests/helpers/lookthrough-world.ts:
//
//   Papa    HDFC Bank 20 + 10 = 30, Infosys 20, Cummins India 10            lists 60 in 3 companies
//   Quebec  HDFC Bank 10, Infosys 25, Cummins Inc 12, Nil Weight 1          lists 48 in 4
//   Hotel   (hybrid, 60% equity) HDFC Bank 25, Hotel Own Company 35         lists 60 in 2
//   Romeo   HDFC Bank 7.126, Romeo Own Company 80                           lists 87.126 in 2
//   Papa and Quebec  min(30, 10) + min(20, 25) = 30                         (the live page's way would add Cummins and "Others")
//   Papa and Hotel   min(30, 25) = 25                                       (the hybrid's weight in its sleeve would be 41.67)
//   Quebec and Hotel min(10, 25) = 10
//   Romeo and any    7.126, which reads 7.13

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { OverlapResult } from '../../../app/src/model/lookthrough.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { CLASSES_NOT_FUNDS, computeOverlap, overlapNotCovered, selectOverlap } from '../../../app/src/engine/overlap.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';

const CR = 1e7;
let folio = 0;
const row = (name: string, over: Partial<BookRow> = {}): BookRow => bookRow({ name, asset: 'Equity', mv: CR, folio: `F${++folio}`, ...over });
const PAPA = 'Papa Flexi Cap Fund-Reg(G)';
const QUEBEC = 'Quebec Large Cap Fund-Reg(G)';
const HOTEL = 'Hotel Aggressive Hybrid Fund-Reg(G)';
const ROMEO = 'Romeo Value Fund-Reg(G)';

function run(book: readonly BookRow[]) {
  const review = reviewOf(book);
  const hs = review.holdings.filter((h) => h.inclusion.status === 'included');
  const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, WORLD)] as const)));
  return { review, hs, items, o: computeOverlap(items) };
}
/** Each pair as [fund, fund, figure, common companies]. */
const table = (o: OverlapResult): unknown[] => o.pairs.map((p) => [o.funds[p.a]!.sourceKey, o.funds[p.b]!.sourceKey, p.pct.kind === 'value' ? p.pct.v : p.pct.reason, p.commonCompanies]);
const val = (x: { kind: string }): number => (x as { v: number }).v;

describe('overlap', () => {
  test('the smaller weight of each common company, in the whole fund, by company and not by spelling', () => {
    const { o } = run([row(PAPA), row(QUEBEC), row(HOTEL, { asset: 'Hybrid' }), row(ROMEO)]);
    assert.deepEqual(table(o), [
      [PAPA, QUEBEC, 30, 2], [PAPA, HOTEL, 25, 1], [PAPA, ROMEO, 7.13, 1], [QUEBEC, HOTEL, 10, 1], [QUEBEC, ROMEO, 7.13, 1], [HOTEL, ROMEO, 7.13, 1],
    ]);
    assert.equal(o.unavailable, null);
    assert.deepEqual(o.funds.map((f) => [f.index, f.companies, val(f.listedPct), f.provider]),
      [[0, 3, 60, 'equity-vendor'], [1, 4, 48, 'equity-vendor'], [2, 2, 60, 'hybrid-vendor'], [3, 2, 87.126, 'equity-vendor']]);
    assert.deepEqual([o.funds[0]!.listedPct.kind === 'value' && o.funds[0]!.listedPct.unit, o.pairs[0]!.pct.kind === 'value' && o.pairs[0]!.pct.unit], ['pct', 'pct']);
  });

  test('a pair does not depend on the order of the funds, and each pair is there once', () => {
    const forward = run([row(PAPA), row(QUEBEC), row(HOTEL, { asset: 'Hybrid' })]).o;
    const back = run([row(HOTEL, { asset: 'Hybrid' }), row(QUEBEC), row(PAPA)]).o;
    const set = (o: OverlapResult): string[] => o.pairs.map((p) => `${[o.funds[p.a]!.sourceKey, o.funds[p.b]!.sourceKey].sort().join('|')}=${val(p.pct)}`).sort();
    assert.deepEqual(set(back), set(forward));
    assert.equal(forward.pairs.length, 3);
    assert.ok(forward.pairs.every((p) => p.a < p.b), 'neither the diagonal nor a pair twice');
  });

  test('99.5 and above reads 100, 99.49 does not, and no pair reads above 100', () => {
    const i = (n: string): string => `Index ${n} Fund-Reg(G)`;
    /* one and two: 50.25 + 49.35 = 99.6; one and three: 50 + 49.49; one and four: 50 + 49.5; two and four: 50 + 49.35 = 99.35 */
    assert.deepEqual(table(run([row(i('One')), row(i('Two')), row(i('Three')), row(i('Four'))]).o), [
      [i('One'), i('Two'), 100, 2], [i('One'), i('Three'), 99.49, 2], [i('One'), i('Four'), 100, 2],
      [i('Two'), i('Three'), 99.35, 2], [i('Two'), i('Four'), 99.35, 2], [i('Three'), i('Four'), 99.49, 2],
    ]);
    const over = run([row('Over One Fund-Reg(G)'), row('Over Two Fund-Reg(G)')]).o;
    assert.deepEqual(table(over), [['Over One Fund-Reg(G)', 'Over Two Fund-Reg(G)', 100, 2]]);
    assert.equal(val(over.funds[0]!.listedPct), 102.5, 'what the source lists is shown as it is');
  });

  test('nothing in common is a real 0', () => {
    assert.deepEqual(table(run([row(PAPA), row('Over One Fund-Reg(G)')]).o), [[PAPA, 'Over One Fund-Reg(G)', 0, 0]]);
  });

  test('one fund held by two clients through two distributors is one fund, with every holder', () => {
    const { review, hs, o } = run([
      row(PAPA, { client: 'Sample Client A', dist: 'North' }), row(QUEBEC, { client: 'Sample Client A', dist: 'North' }),
      row(PAPA, { client: 'Sample Client B', dist: 'South', mv: 2.5 * CR }), row(PAPA, { client: 'Sample Client B', dist: '', mv: CR }),
    ]);
    assert.deepEqual(o.funds.map((f) => f.sourceKey), [PAPA, QUEBEC]);
    const papa = o.funds[0]!;
    assert.deepEqual(papa.holdingIds, [hs[0]!.id, hs[2]!.id, hs[3]!.id]);
    assert.equal(val(papa.cmv), 4.5);
    assert.deepEqual(papa.clientIds, review.clients.map((c) => c.id));
    assert.deepEqual(papa.distributorIds, review.distributors.map((d) => d.id), 'a holding without a distributor adds none');
    assert.deepEqual(table(o), [[PAPA, QUEBEC, 30, 2]]);
  });

  test('funds without a company list are listed with the reason and are in no pair; shares, bonds, gold and debt funds are no such funds', () => {
    const { hs, items, o } = run([
      row(PAPA), row(QUEBEC),
      row('Tango Overseas Fund of Fund', { cat: 'FoF' }), row('Uniform Unknown Equity Fund-Reg(G)'), row('Sierra Nameless Fund-Reg(G)'),
      row('Victor Long Short SIF', { product: 'SIF' }), row('Whiskey Growth PMS', { product: 'PMS' }),
      row('HDFC Bank', { product: 'Direct Equity' }), row('Xray Tools Ltd.', { product: 'Direct Equity' }), row('Yankee Bond', { asset: '', product: 'Bonds' }),
      row('Zeta Gold ETF', { asset: 'Commodity' }), row('Delta Corporate Bond Fund-Reg(G)', { asset: 'Debt' }), row(ROMEO, { mv: 0 }),
      /* not held, so nothing of them is missing: a REIT and a fund of zero value, a fund another row holds */
      row('Nil Office REIT', { asset: 'REITs/InvITs', product: 'REIT', mv: 0 }), row('Tango Overseas Fund of Fund', { cat: 'FoF', mv: 0, client: 'Sample Client B' }), row(PAPA, { mv: 0, client: 'Sample Client B' }),
    ]);
    assert.deepEqual(o.funds.map((f) => f.sourceKey), [PAPA, QUEBEC]);
    assert.equal(o.pairs.length, 1);
    const name = new Map(hs.map((h) => [h.id, h.instrumentName]));
    const listed = overlapNotCovered(items);
    assert.deepEqual(listed.map((e) => [name.get(e.holdingId), e.code]), [
      ['Tango Overseas Fund of Fund', 'fund-of-funds'], ['Uniform Unknown Equity Fund-Reg(G)', 'scheme-not-in-analytics'],
      ['Sierra Nameless Fund-Reg(G)', 'sleeve-not-in-analytics'], ['Victor Long Short SIF', 'class-without-data'],
      ['Whiskey Growth PMS', 'scheme-not-in-analytics'],
    ]);
    assert.equal(listed[2]!.reason, 'The analytics of this scheme name no company');
    assert.deepEqual(o.notCovered, listed, 'the result carries the list (I-33 OverlapResult.notCovered)');
    assert.ok(listed.every((e) => e.reason.length > 0 && e.cmv.kind === 'value'));
  });

  test('every class listed as no fund is a class of the reference rules', () => {
    const labels = new Set([...JSON.stringify(refdataBlock('PRODUCT_CLASS_RULES')).matchAll(/"label":"([^"]+)"/g)].map((m) => m[1]!));
    for (const c of CLASSES_NOT_FUNDS) assert.ok(labels.has(c), c);
    assert.deepEqual([...labels].filter((l) => !CLASSES_NOT_FUNDS.has(l)).sort(), ['GIFT City funds', 'Offshore funds'], 'what is left is a fund class');
  });

  test('why there is no pair', () => {
    const why = (book: BookRow[]): unknown[] => { const u = run(book).o; return [u.pairs.length, u.unavailable?.status, u.unavailable?.reason]; };
    assert.deepEqual(why([row(PAPA), row(PAPA, { client: 'Sample Client B' })]), [0, 'NOT APPLICABLE', 'the scope holds fewer than two funds with equity']);
    assert.deepEqual(why([row(PAPA), row('Uniform Unknown Equity Fund-Reg(G)')]), [0, 'NOT AVAILABLE IN SUPPLIED DATA', 'fewer than two funds of the scope have a company list']);
    /* one fund without data under two holders is one fund; two such funds could be a pair; a fund of zero value is not held */
    const X = 'Uniform Unknown Equity Fund-Reg(G)';
    assert.equal(why([row(X), row(X, { client: 'Sample Client B' })])[1], 'NOT APPLICABLE');
    assert.equal(why([row(X), row('Tango Overseas Fund of Fund', { cat: 'FoF' })])[1], 'NOT AVAILABLE IN SUPPLIED DATA');
    assert.equal(why([row(PAPA), row(QUEBEC, { mv: 0 })])[1], 'NOT APPLICABLE');
    const none = computeOverlap([]);
    assert.deepEqual([none.funds, none.pairs, none.unavailable?.reason, none.notCovered], [[], [], 'the scope has no included holding', []]);
  });

  test('the fund key holds the provider: an uploaded statement of a scheme is its own fund beside the vendor record of it', () => {
    const { items } = run([row(PAPA), row(PAPA, { client: 'Sample Client B' })]);
    assert.equal(computeOverlap(items).funds.length, 1);
    const two = computeOverlap([items[0]!, { ...items[1]!, lt: { ...items[1]!.lt, provider: 'soa-upload' } }]);
    /* the same lists: min(30, 30) + min(20, 20) + min(10, 10) = 60 */
    assert.deepEqual([two.funds.map((f) => f.provider), table(two)], [['equity-vendor', 'soa-upload'], [[PAPA, PAPA, 60, 3]]]);
  });
});

describe('overlap selection (U-26)', () => {
  const o = run([row(PAPA), row(QUEBEC), row(HOTEL, { asset: 'Hybrid' }), row(ROMEO)]).o;
  const pick = (selected: number[], thresholdPct: number): unknown => {
    const s = selectOverlap(o, { selected, thresholdPct });
    return [s.selected, s.thresholdPct, s.pairs.map((p) => [p.a, p.b, val(p.pct)]), s.pairsAmongSelected];
  };
  test('the pairs among the chosen funds at or above the threshold, largest first', () => {
    assert.deepEqual(pick([0, 1, 2, 3], 25), [[0, 1, 2, 3], 25, [[0, 1, 30], [0, 2, 25]], 6]);
    assert.deepEqual(pick([0, 1, 2, 3], 25.01), [[0, 1, 2, 3], 25.01, [[0, 1, 30]], 6]);
    /* the threshold meets the figure shown: 7.126 reads 7.13 */
    assert.deepEqual(pick([3, 1, 0], 7.13), [[0, 1, 3], 7.13, [[0, 1, 30], [0, 3, 7.13], [1, 3, 7.13]], 3]);
    assert.deepEqual(pick([2, 1, 1], 0), [[1, 2], 0, [[1, 2, 10]], 1]);
    assert.deepEqual(pick([2], 0), [[2], 0, [], 0]);
    assert.deepEqual(pick([], 0), [[], 0, [], 0]);
  });
  test('a threshold of exactly 100 is allowed and keeps the pairs that read 100', () => {
    const i = (n: string): string => `Index ${n} Fund-Reg(G)`;
    /* One and Two read 100 (99.6), One and Three 99.49, Two and Three 99.35 */
    const x = run([row(i('One')), row(i('Two')), row(i('Three'))]).o;
    const s = selectOverlap(x, { selected: [0, 1, 2], thresholdPct: 100 });
    assert.deepEqual([s.pairs.map((p) => [p.a, p.b, val(p.pct)]), s.pairsAmongSelected], [[[0, 1, 100]], 3]);
  });
  test('refuses a fund the matrix does not have and a threshold that is no percentage', () => {
    for (const bad of [{ selected: [4], thresholdPct: 0 }, { selected: [-1], thresholdPct: 0 }, { selected: [0], thresholdPct: -1 }, { selected: [0], thresholdPct: 101 }, { selected: [0], thresholdPct: NaN }]) {
      assert.throws(() => selectOverlap(o, bad), RangeError, JSON.stringify(bad));
    }
  });
  test('choosing leaves the result as it was', () => {
    const before = JSON.stringify(o);
    selectOverlap(o, { selected: [3, 0], thresholdPct: 5 });
    assert.equal(JSON.stringify(o), before);
  });
});
