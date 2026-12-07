// covers: E-40 U-26 KI-030 KI-041 M4
// The overlap view-model (views/overlap.ts): what the matrix, the pair list, the chips and the counts print. Book K of the
// plan (Alpha, Beta, Gamma) is given as an engine result, worked by hand from the weights; the engine-driven cases run the
// synthetic world of tests/helpers/lookthrough-world.ts. The figures are checked on the PRINTED text.
//
//   Alpha  HDFC Bank 50, Infosys 40        Beta  HDFC Bank 60        Gamma  Infosys 70
//   Alpha and Beta   min(50, 60) = 50      Alpha and Gamma  min(40, 70) = 40      Beta and Gamma  nothing in common = 0
//   At 45%: Alpha and Beta only.
//   Engine world: Papa and Quebec 30, Papa and Hotel 25, Quebec and Hotel 10 (tests/unit/engine/overlap.test.ts).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import type { OverlapFund, OverlapResult } from '../../../app/src/model/lookthrough.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { computeOverlap, selectOverlap } from '../../../app/src/engine/overlap.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { present } from '../../../app/src/engine/value.ts';
import { HEAT_LEGEND, buildOverlapVM, chipUnion, heatBand, overlapCountSentence, overlapHeatBandOf, type OverlapHolding } from '../../../app/src/views/overlap.ts';
import type { OverlapVM } from '../../../app/src/views/overlap-vm.ts';

const CR = 1e7;
let folio = 0;
const row = (name: string, over: Partial<BookRow> = {}): BookRow => bookRow({ name, asset: 'Equity', mv: CR, folio: `F${++folio}`, ...over });
const PAPA = 'Papa Flexi Cap Fund-Reg(G)';
const QUEBEC = 'Quebec Large Cap Fund-Reg(G)';
const HOTEL = 'Hotel Aggressive Hybrid Fund-Reg(G)';
const SIERRA = 'Sierra Nameless Fund-Reg(G)';
const prov = { sources: ['test'], method: 'by hand' };

/** The engine's overlap of a synthetic book, with its holdings. */
function engine(book: readonly BookRow[]) {
  const review = reviewOf(book);
  const hs = review.holdings.filter((h) => h.inclusion.status === 'included');
  const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, WORLD)] as const)));
  return { hs, result: computeOverlap(items) };
}

/** Book K as the engine would return it: three funds, the pairs worked out by hand. */
function bookK(): { result: OverlapResult; holdings: OverlapHolding[] } {
  const names = ['Alpha Flexi Cap Fund', 'Beta Balanced Advantage Fund', 'Gamma Arbitrage Fund'];
  const holdings: OverlapHolding[] = names.map((n, i) => ({
    id: `h${i}` as HoldingId, instrumentName: n, assetClass: i === 0 ? 'Equity' : 'Hybrid', product: 'Mutual Funds', categoryLabel: null,
    clientId: null, clientLabel: null, distributorId: null, distributorLabel: null,
  }));
  const funds: OverlapFund[] = names.map((_, i) => ({
    index: i, sourceKey: names[i]!, label: names[i]!, provider: 'equity-vendor', asOn: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'no date' },
    holdingIds: [`h${i}` as HoldingId], clientIds: [], distributorIds: [], cmv: present(1, 'cr', prov),
    companies: [2, 1, 1][i]!, listedPct: present([90, 60, 70][i]!, 'pct', prov),
    weightPct: present(1, 'pct', prov), hybrid: i > 0,
  }));
  const pair = (a: number, b: number, v: number, n: number) => ({ a, b, pct: present(v, 'pct', prov), commonCompanies: n });
  return { result: { funds, pairs: [pair(0, 1, 50, 1), pair(0, 2, 40, 1), pair(1, 2, 0, 0)], unavailable: null, notCovered: [] }, holdings };
}

const texts = (vm: OverlapVM): string[] => [
  ...vm.notes.map((n) => n.text), vm.unavailable?.text ?? '', overlapCountSentence(vm), ...vm.notCovered.map((n) => n.reason), ...vm.legend.map((l) => l.label),
  vm.hybridNote ?? '',
];

describe('overlap view-model: known answers', () => {
  const { result, holdings } = bookK();
  const view = (thresholdPct: number, selected = [0, 1, 2]) => buildOverlapVM({ result, holdings, selection: selectOverlap(result, { selected, thresholdPct }) });

  test('book K: 50.00, 40.00 and 0.00 print in the matrix, the diagonal reads 100.00%', () => {
    const vm = view(0);
    assert.deepEqual(vm.matrix.cells.map((r) => r.map((c) => c.text)), [
      ['100.00%', '50.00%', '40.00%'],
      ['50.00%', '100.00%', '0.00%'],
      ['40.00%', '0.00%', '100.00%'],
    ]);
    assert.deepEqual(vm.matrix.cells.map((r) => r.map((c) => c.heat)), [
      ['self', 'very-high', 'high'], ['very-high', 'self', 'none'], ['high', 'none', 'self'],
    ]);
    assert.deepEqual(vm.funds.map((f) => [f.number, f.label, f.cmv.display.text, f.listedPct.display.text, f.listedInPart]), [
      [1, 'Alpha Flexi Cap Fund', '1.00', '90.00%', true], [2, 'Beta Balanced Advantage Fund', '1.00', '60.00%', true], [3, 'Gamma Arbitrage Fund', '1.00', '70.00%', true],
    ]);
  });

  test('book K: the pairs at or above 0% and at 45%', () => {
    assert.deepEqual(view(0).pairs.map((p) => [p.labelA, p.labelB, p.figure.display.text]), [
      ['Alpha Flexi Cap Fund', 'Beta Balanced Advantage Fund', '50.00%'], ['Alpha Flexi Cap Fund', 'Gamma Arbitrage Fund', '40.00%'], ['Beta Balanced Advantage Fund', 'Gamma Arbitrage Fund', '0.00%'],
    ]);
    const at45 = view(45);
    assert.deepEqual(at45.pairs.map((p) => [p.labelA, p.labelB, p.figure.display.text]), [['Alpha Flexi Cap Fund', 'Beta Balanced Advantage Fund', '50.00%']]);
    assert.deepEqual([at45.counts.pairsShown, at45.counts.pairsAmongSelected, at45.counts.selected, at45.counts.funds], [1, 3, 3, 3]);
    assert.equal(overlapCountSentence(at45), '1 of 3 pairs among the 3 selected funds is at or above 45.00%');
  });

  test('choosing funds changes no figure: two of three funds show the same pair', () => {
    const vm = view(0, [0, 2]);
    assert.deepEqual(vm.matrix.cells.map((r) => r.map((c) => c.text)), [['100.00%', '40.00%'], ['40.00%', '100.00%']]);
    assert.deepEqual(vm.matrix.fundIndexes, [0, 2]);
    assert.deepEqual(vm.funds.map((f) => f.selected), [true, false, true]);
  });

  test('the figures carry the engine value unrounded and every key is unique', () => {
    const vm = view(0);
    const ab = vm.matrix.cells[0]![1]!.figure!;
    assert.deepEqual([ab.value.kind === 'value' && ab.value.v, ab.value.kind === 'value' && ab.value.unit], [50, 'pct']);
    const keys = [...vm.funds.flatMap((f) => [f.cmv.key, f.companies.key, f.listedPct.key]), ...vm.matrix.cells.flat().filter((c) => c.figure).map((c) => c.key), ...vm.pairs.map((p) => p.figure.key)];
    assert.equal(new Set(keys).size, keys.length);
  });

  test('a selection naming a fund the result does not have is refused', () => {
    const bad = { selected: [0, 5], thresholdPct: 0, pairs: [], pairsAmongSelected: 0 };
    assert.throws(() => buildOverlapVM({ result, holdings, selection: bad }), RangeError);
  });

  test('no sentence of the screen holds an en or em dash (D-029)', () => {
    for (const t of texts(view(45))) assert.ok(!/[–—]/.test(t), t);
  });

  test('W-85: the whole-fund note names the hybrid funds ticked (Beta and Gamma), only when a matrix is drawn', () => {
    const lead = 'Overlap with another fund is measured on the whole fund, so its debt and cash count as "no overlap".';
    assert.equal(view(0).hybridNote, `${lead} This applies to: 2. Beta Balanced Advantage Fund; 3. Gamma Arbitrage Fund.`);
    assert.deepEqual(view(0).hybridFundIndexes, [1, 2]);
    assert.equal(view(0, [0, 1]).hybridNote, `${lead} This applies to: 2. Beta Balanced Advantage Fund.`);
    for (const sel of [[0], [1], []]) assert.deepEqual([view(0, sel).hybridNote, view(0, sel).hybridFundIndexes], [null, []], String(sel));
    /* no hybrid in the book: no note, the gross note as before */
    const eq: OverlapResult = { ...result, funds: result.funds.map((f) => ({ ...f, hybrid: false })) };
    const vm = buildOverlapVM({ result: eq, holdings, selection: selectOverlap(eq, { selected: [0, 1, 2], thresholdPct: 0 }) });
    assert.equal(vm.hybridNote, null);
    assert.equal(vm.measureNote, view(0).measureNote);
  });
});

describe('overlap view-model: heat and chips', () => {
  test('the band of a figure, at the edges', () => {
    /* W-23: 'none' follows the count of common companies, not the figure */
    const band = (v: number) => heatBand(present(v, 'pct', prov), 1);
    /* W-85 (KI-401): 15 / 35 / 50, judged on the figure as printed (34.995 prints 35.00%) */
    assert.deepEqual([0, 0.01, 14.99, 15, 34.99, 35, 49.99, 50, 100].map(band), ['low', 'low', 'low', 'medium', 'medium', 'high', 'high', 'very-high', 'very-high']);
    assert.deepEqual([14.994, 14.995, 34.994, 34.995, 49.995].map(band), ['low', 'medium', 'medium', 'high', 'very-high']);
    assert.equal(heatBand({ kind: 'value', v: Number.NaN, unit: 'pct', prov }, 1), 'no-figure');
    assert.throws(() => overlapHeatBandOf(Number.NaN), RangeError);
    assert.deepEqual(HEAT_LEGEND.map((l) => l.label), ['The same fund', 'No company in common', 'Under 15%', '15% to under 35%', '35% to under 50%', '50% or more']);
    assert.equal(heatBand(present(0, 'pct', prov), 0), 'none');
    assert.equal(heatBand({ kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'x' }, null), 'no-figure');
    assert.deepEqual(HEAT_LEGEND.map((l) => l.band), ['self', 'none', 'low', 'medium', 'high', 'very-high']);
  });

  test('chips are one per value of asset class, product, category, client and distributor; a chip is the union of its funds', () => {
    const { hs, result } = engine([
      row(PAPA, { cat: 'Flexi Cap Fund', client: 'Sample Client A', dist: 'Centricity' }),
      row(QUEBEC, { cat: 'Large Cap Fund', client: 'Sample Client B', dist: 'Other Distributor' }),
      row(HOTEL, { asset: 'Hybrid', cat: 'Flexi Cap Fund', client: 'Sample Client A', dist: 'Other Distributor' }),
    ]);
    const vm = buildOverlapVM({ result, holdings: hs, selection: selectOverlap(result, { selected: [0], thresholdPct: 0 }) });
    const chip = (id: string) => vm.chips.find((c) => c.label === id)!;
    assert.deepEqual(vm.chips.map((c) => [c.dimension, c.label, c.fundIndexes]), [
      ['assetClass', 'Equity', [0, 1]], ['assetClass', 'Hybrid', [2]], ['product', 'Mutual Funds', [0, 1, 2]],
      ['category', 'Flexi Cap Fund', [0, 2]], ['category', 'Large Cap Fund', [1]],
      ['client', 'Sample Client A', [0, 2]], ['client', 'Sample Client B', [1]],
      ['distributor', 'Centricity', [0]], ['distributor', 'Other Distributor', [1, 2]],
    ]);
    assert.equal(chip('Flexi Cap Fund').selectedCount, 1);
    assert.deepEqual(chipUnion(vm.chips, [chip('Hybrid').id, chip('Sample Client B').id]), [1, 2]);
    assert.deepEqual(chipUnion(vm.chips, [chip('Flexi Cap Fund').id, chip('Hybrid').id]), [0, 2]);
    assert.deepEqual(chipUnion(vm.chips, []), []);
  });
});

describe('overlap view-model: engine figures (synthetic world)', () => {
  test('Papa, Quebec and Hotel: 30.00, 25.00 and 10.00, the hybrid at the weight it holds', () => {
    const { hs, result } = engine([row(PAPA), row(QUEBEC), row(HOTEL, { asset: 'Hybrid' })]);
    const vm = buildOverlapVM({ result, holdings: hs, selection: selectOverlap(result, { selected: [0, 1, 2], thresholdPct: 0 }) });
    assert.deepEqual(vm.pairs.map((p) => [p.labelA.slice(0, 5), p.labelB.slice(0, 5), p.figure.display.text, p.commonCompanies]), [
      ['Papa ', 'Quebe', '30.00%', 2], ['Papa ', 'Hotel', '25.00%', 1], ['Quebe', 'Hotel', '10.00%', 1],
    ]);
    assert.deepEqual(vm.funds.map((f) => f.listedPct.display.text), ['60.00%', '48.00%', '60.00%']);
    assert.ok(vm.notes.some((n) => n.id === 'listed-in-part'));
  });

  test('a fund without a company list is shown as not covered, in no matrix, pair, count or percentage', () => {
    const { hs, result } = engine([row(PAPA), row(QUEBEC), row(SIERRA, { mv: 2 * CR })]);
    assert.equal(result.notCovered.length, 1);
    const vm = buildOverlapVM({ result, holdings: hs, selection: selectOverlap(result, { selected: [0, 1], thresholdPct: 0 }) });
    assert.deepEqual(vm.notCovered.map((n) => [n.label.slice(0, 6), n.cmv.display.text, n.reason]), [['Sierra', '2.00', result.notCovered[0]!.reason]]);
    assert.equal(vm.counts.notCovered, 1);
    assert.deepEqual([vm.counts.funds, vm.counts.pairsAmongSelected, vm.pairs.length], [2, 1, 1]);
    assert.ok(vm.funds.every((f) => !f.label.startsWith('Sierra')));
    assert.ok(vm.pairs.every((p) => !p.labelA.startsWith('Sierra') && !p.labelB.startsWith('Sierra')));
    assert.ok(vm.chips.every((c) => c.fundIndexes.every((i) => i < 2)));
    const printed = [...vm.matrix.cells.flat().map((c) => c.text), ...vm.pairs.map((p) => p.figure.display.text)];
    assert.deepEqual(printed, ['100.00%', '30.00%', '30.00%', '100.00%', '30.00%'], 'no percentage belongs to the fund without a list');
    const note = vm.notes.find((n) => n.id === 'not-covered')!;
    assert.match(note.text, /not at 0% overlap/);
    assert.ok(vm.notCovered[0]!.cmv.notes.includes('not-covered'));
  });

  test('fewer than two funds: no pair, a sentence that says why, and no 0%', () => {
    const { hs, result } = engine([row(PAPA), row(SIERRA)]);
    const vm = buildOverlapVM({ result, holdings: hs, selection: selectOverlap(result, { selected: [0], thresholdPct: 0 }) });
    assert.deepEqual(vm.matrix.cells.map((r) => r.map((c) => c.text)), [['100.00%']]);
    assert.equal(vm.pairs.length, 0);
    assert.equal(vm.unavailable?.status, STATUS.NOT_AVAILABLE);
    assert.equal(vm.unavailable?.text, 'Overlap is not available in supplied data: fewer than two funds of the scope have a company list.');
    assert.equal(vm.notCovered.length, 1);
  });
});
