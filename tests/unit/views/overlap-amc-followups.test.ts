// covers: E-23 E-40 U-21 U-26 OD-1 M4
// W-23 Part C: the review follow-ups of the overlap and fund-house view-models (V-04, 3 Dec 2026). Each case is a figure
// worked by hand on a synthetic engine result, checked on the printed text.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import type { AmcConcentration, AmcLine, OverlapFund, OverlapResult } from '../../../app/src/model/lookthrough.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { computeOverlap, selectOverlap } from '../../../app/src/engine/overlap.ts';
import { amcHouseNames, computeAmc } from '../../../app/src/engine/aggregate/amc.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import * as overlapView from '../../../app/src/views/overlap.ts';
import { buildAmcVM } from '../../../app/src/views/amc.ts';

const prov = { sources: ['test'], method: 'by hand' };
const CAP = 20;
/** A house line as the engine gives it: breach strictly above the cap, unrounded (engine/aggregate/amc.ts). */
const house = (key: string, pct: number): AmcLine => ({ key, name: key, holdingIds: [], cr: present(pct, 'cr', prov), pct: present(pct, 'pct', prov), breach: pct > CAP + 1e-9 });
const amcOf = (houses: AmcLine[], book = present(100, 'cr', prov)): AmcConcentration => ({
  book, bookHoldings: houses.length, capPct: CAP, houses, notGiven: null,
  breaches: houses.filter((h) => h.breach).map((h) => h.key), excluded: [], outsideBook: { holdings: 0, cmv: present(0, 'cr', prov) },
  pctTotal: book.kind === 'value' && book.v > 0 ? present(100, 'pct', prov) : missing(STATUS.NOT_APPLICABLE, 'no book', prov),
});

describe('C1: a share printed beside its cap verdict is never ambiguous', () => {
  test('19.996 prints 19.996% Within; 20.000 prints 20.00% Within; 20.004 prints 20.004% Above; 25 prints 25.00%', () => {
    const vm = buildAmcVM({ amc: amcOf([house('A', 25), house('B', 20.004), house('C', 20), house('D', 19.996)]), holdings: [] });
    assert.deepEqual(vm.rows.map((r) => [r.name, r.pct.display.text, r.capText]), [
      ['A', '25.00%', 'Above the cap'], ['B', '20.004%', 'Above the cap'], ['C', '20.00%', 'Within the cap'], ['D', '19.996%', 'Within the cap'],
    ]);
    /* the value stays the engine's, unrounded */
    assert.equal(vm.rows[1]!.pct.value.kind === 'value' && vm.rows[1]!.pct.value.v, 20.004);
  });
});

describe('C3: no test could run', () => {
  test('a family scope with no positive mutual-fund value says the cap could not be tested, never "no house above"', () => {
    const vm = buildAmcVM({ amc: amcOf([], missing(STATUS.NOT_APPLICABLE, 'the scope holds no mutual fund', prov)), holdings: [] });
    assert.equal(vm.capSentence, 'The fund-house cap could not be tested: the mutual-fund book of this scope has no positive value.');
  });
});

describe('C5: a share total from the engine, printed as a total row', () => {
  test('three equal houses print 33.33% each and a total of 100.00% with the rounding note', () => {
    let n = 0;
    const row = (amc: string): BookRow => bookRow({ name: `Made Up Fund ${++n}`, asset: 'Equity', amc, mv: 1e7, folio: `C${n}` });
    const hs = reviewOf([row('HDFC'), row('SBI Mutual Fund'), row('Axis')]).holdings.filter((h) => h.inclusion.status === 'included');
    const amc = computeAmc(hs, CAP, amcHouseNames(hs));
    assert.ok(amc.pctTotal.kind === 'value' && Math.abs(amc.pctTotal.v - 100) < 1e-9);
    const vm = buildAmcVM({ amc, holdings: hs });
    assert.deepEqual(vm.rows.map((r) => r.pct.display.text), ['33.33%', '33.33%', '33.33%']);
    assert.deepEqual([vm.total!.pct.display.text, vm.total!.kind], ['100.00%', 'total']);
    assert.ok(vm.total!.pct.notes.includes('amc-rounding'));
  });
});

describe('C2, C4, C5: overlap', () => {
  const fund = (i: number, label: string): OverlapFund => ({
    index: i, sourceKey: `key ${i}`, label, provider: 'equity-vendor', asOn: missing(STATUS.NOT_AVAILABLE, 'no date'),
    holdingIds: [`h${i}` as HoldingId], clientIds: [], distributorIds: [], cmv: present(1, 'cr', prov), companies: 1, listedPct: present(100, 'pct', prov),
    weightPct: present(1, 'pct', prov), hybrid: false,
  });
  const pair = (a: number, b: number, v: number, common: number) => ({ a, b, pct: present(v, 'pct', prov), commonCompanies: common });
  const result: OverlapResult = {
    funds: [fund(0, 'Alpha Fund'), fund(1, 'Beta Fund'), fund(2, 'Gamma Fund')],
    pairs: [pair(0, 1, 0, 1), pair(0, 2, 0, 0), pair(1, 2, 12, 3)], unavailable: null, notCovered: [],
  };
  const vm = overlapView.buildOverlapVM({ result, holdings: [], selection: selectOverlap(result, { selected: [0, 1, 2], thresholdPct: 0 }) });

  test('C2: a pair at 0.00% with one company in common is not "No company in common"; one with none is', () => {
    assert.deepEqual([vm.matrix.cells[0]![1]!.text, vm.matrix.cells[0]![1]!.heat], ['0.00%', 'low']);
    assert.deepEqual([vm.matrix.cells[0]![2]!.text, vm.matrix.cells[0]![2]!.heat], ['0.00%', 'none']);
    assert.equal(vm.pairs.find((p) => p.a === 0 && p.b === 1)!.heat, 'low');
  });

  test('C4: the heat cut points (the owner\'s ruling of 7 Dec 2026, W-85) and the "listed in part" line (a default) are named constants', () => {
    assert.deepEqual(overlapView.HEAT_BAND_FROM_PCT, { low: 0, medium: 15, high: 35, 'very-high': 50 });
    assert.equal(overlapView.LISTED_IN_PART_BELOW_PCT, 99.5);
  });

  test('C5: the fund label is the engine\'s, not the first holding\'s name the view would look up', () => {
    assert.deepEqual(vm.funds.map((f) => f.label), ['Alpha Fund', 'Beta Fund', 'Gamma Fund']);
    const book = [bookRow({ name: 'Papa Flexi Cap Fund-Reg(G)', asset: 'Equity', mv: 1e7, folio: 'L1' })];
    const hs = reviewOf(book).holdings.filter((h) => h.inclusion.status === 'included');
    const r = computeOverlap(itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, WORLD)] as const))));
    assert.equal(r.funds[0]!.label, hs[0]!.instrumentName);
  });
});
