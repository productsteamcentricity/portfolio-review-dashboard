// covers: CR-0016 KI-054 KI-322
// The SIF bucket of the Direct list (app/src/engine/returns/performance.ts): a SIF's own Direct plan by scheme identity,
// a blank row when the data has none, the Regular bucket when there is no Direct block; its title and workbook rows.
// Fictional schemes and figures.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { PerformanceSources, PerfRecord } from '../../../app/src/engine/returns/performance.ts';
import { computePerformance } from '../../../app/src/engine/returns/performance.ts';
import { performanceSourcesFrom } from '../../../app/src/data/performance-sources.ts';
import { buildPerformanceVM } from '../../../app/src/views/performance.ts';
import { performanceSheet } from '../../../app/src/exports/xlsx/sheets/performance.ts';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { FILE_BLOCK_TEXT } from '../../helpers/node-wiring.ts';

let n = 0;
const h = (name: string, product: string, key?: string): Holding => ({
  id: `s${n += 1}`, instrumentName: name, product, assetClass: 'Equity', categoryLabel: product === 'SIF' ? 'Long-Short Fund' : 'Large Cap Fund', inclusion: { status: 'included' },
  cmv: { kind: 'value', v: 1, unit: 'cr', prov: { sources: [], method: 't' } },
  instrument: key ? { productClass: product === 'SIF' ? 'SIF' : 'MF', nameKey: name, vendorKey: key, resolution: { method: 'name-match', confidence: 'exact' } } : null,
}) as unknown as Holding;
const day = (d: number): Value<DayNumber> => ({ kind: 'value', v: d as DayNumber, unit: 'date', prov: { sources: [], method: 't' } });
const rec = (m1: number, si: number): PerfRecord => ({ aum: 100, inception: '2026-06-08', r: { '1M': m1, '3M': null, SI: si } });
const A = 'Alphazed Equity Long-Short Fund-Reg(G)', A_DIR = 'Alphazed Equity Long-Short Fund(G)-Direct Plan', B = 'Betaquil Hybrid Long-Short Fund-Reg(G)';
const SRC: PerformanceSources = {
  MF: { 'Alpha Large Cap Fund-Reg(G)': rec(3, 9) }, MF_DIRECT: null, PMS: null, AIF: null, STOCK: null, BENCH: {},
  SIF: { [A]: rec(1.5, 4), [B]: rec(2.5, 5) }, SIF_DIRECT: { [A_DIR]: rec(1.75, 4.6) },
  asOn: { MF: day(20787), SIF: day(20787), SIF_DIRECT: day(20786) },
  rules: parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES')),
};
const H = [h('Alphazed Equity Long Short', 'SIF', A), h('Betaquil Hybrid Long Short', 'SIF', B)];
const sif = (list: ReturnType<typeof computePerformance>['regular'] | null) => list!.find((b) => b.key === 'SIF')!;
const m1 = (f: { r: Partial<Record<'1M', Value<number>>> }): number | null => (f.r['1M']?.kind === 'value' ? f.r['1M'].v : null);

describe('CR-0016: SIF Direct plans in the Direct list', () => {
  const res = computePerformance(H, SRC);
  test('the Regular list is unchanged; the Direct list shows the Direct plan, or a blank row without one', () => {
    assert.deepEqual(sif(res.regular).groups[0]!.funds.map((f) => [f.key, m1(f), f.plan]), [[A, 1.5, 'not-applicable'], [B, 2.5, 'not-applicable']]);
    assert.deepEqual(sif(res.direct).groups[0]!.funds.map((f) => [f.key, m1(f), f.plan]), [[A_DIR, 1.75, 'direct'], [null, null, 'no-direct-twin']]);
    assert.deepEqual(res.noDirectTwin, ['Betaquil Hybrid Long Short']);
  });
  test('a since-inception return of a Direct SIF is not shown either (KI-322)', () => {
    const f = sif(res.direct).groups[0]!.funds[0]!;
    assert.equal(f.r.SI?.kind ?? 'missing', 'missing');
    assert.deepEqual(f.si, { basis: 'not-shown', why: 'basis-not-stated' });
  });
  test('each list carries its own date; the Direct title says Direct plans', () => {
    assert.deepEqual([sif(res.regular).asOn, sif(res.direct).asOn].map((v) => (v.kind === 'value' ? v.v : null)), [20787, 20786]);
    const titles = (['regular', 'direct'] as const).map((p) => buildPerformanceVM(res, p).buckets.find((b) => b.key === 'SIF')!.title);
    assert.doesNotMatch(titles[0]!, /plans/); assert.match(titles[1]!, /^SIF, Direct plans, /);
  });
  test('the workbook lists the Direct SIF rows once, under Direct', () => {
    const rows = JSON.stringify(performanceSheet(res));
    assert.equal(rows.split(A_DIR).length - 1, 1); assert.ok(rows.includes('No Direct plan in the data'));
  });
  test('no Direct block, or no held SIF with a Direct plan: no Direct list for a book without a matched mutual fund', () => {
    assert.equal(computePerformance(H, { ...SRC, SIF_DIRECT: null }).direct, null);
    assert.equal(computePerformance([H[1]!], SRC).direct, null);
  });
  test('with a mutual fund\'s Direct list and no SIF Direct block, the SIF bucket stays the Regular one', () => {
    const r = computePerformance([...H, h('Alpha Large Cap Fund', 'Mutual Funds', 'Alpha Large Cap Fund-Reg(G)')], { ...SRC, MF_DIRECT: { 'Alpha Large Cap Fund(G)-Direct Plan': rec(4, 10) }, SIF_DIRECT: null });
    assert.equal(sif(r.direct), sif(r.regular));
  });
  test('beside a mutual fund with a Direct plan, a SIF without one is a blank row in the Direct list', () => {
    const r = computePerformance([H[1]!, h('Alpha Large Cap Fund', 'Mutual Funds', 'Alpha Large Cap Fund-Reg(G)')], { ...SRC, MF_DIRECT: { 'Alpha Large Cap Fund(G)-Direct Plan': rec(4, 10) } });
    assert.deepEqual(sif(r.direct).groups[0]!.funds.map((f) => [m1(f), f.plan]), [[null, 'no-direct-twin']]);
  });
  test('the sources: the built-in block is read; an uploaded SIF Monitor sets it aside', () => {
    const s = performanceSourcesFrom({ blocks: {}, dates: {} }, FILE_BLOCK_TEXT);
    assert.deepEqual(Object.keys(s.SIF_DIRECT!).length, Object.keys(s.SIF!).length);
    assert.equal(s.asOn.SIF_DIRECT?.kind, 'value');
    const up = performanceSourcesFrom({ blocks: { SIF_PERF: {} }, dates: {} } as unknown as Parameters<typeof performanceSourcesFrom>[0], FILE_BLOCK_TEXT);
    assert.equal(up.SIF_DIRECT, null); assert.equal(up.asOn.SIF_DIRECT, undefined);
  });
});
