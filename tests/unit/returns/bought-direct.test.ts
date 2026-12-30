// covers: E-132 E-147 PERF-06 KI-054
// CR-0077: a Direct plan that a plan buys has the key of the Direct list it was bought from, where a held one has its scheme's
// Regular key. It is read at its own plan's figures, by the same decision for the tables, E-147 and Portfolio Quants.
// Hand-worked on invented figures: Alpha Regular 4.40 / 6.60 / 7.70 and Direct 4.00 / 6.00 / 7.00; Beta Regular 2 / 3 / 4 and Direct
// 3 / 5 / 6; Gamma has a Direct record alone, 1 / 2 / 9.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { FundRow, PerformanceResult, PerformanceSources, PerfRecord } from '../../../app/src/engine/returns/performance.ts';
import { computePerformance } from '../../../app/src/engine/returns/performance.ts';
import { portfolioQuants } from '../../../app/src/engine/returns/quants.ts';
import { buildPerformanceVM } from '../../../app/src/views/performance.ts';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';

const day = (d: number): Value<DayNumber> => ({ kind: 'value', v: d as DayNumber, unit: 'date', prov: { sources: [], method: 't' } });
const OCT31 = 20757, RULES = parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES'));
const rec = (a: number, b: number, c: number): PerfRecord => ({ aum: 100, inception: '2015-01-01', r: { '1Y': a, '3Y': b, '5Y': c } });
const A = 'Alpha Flexi Cap Fund-Reg(G)', AD = 'Alpha Flexi Cap Fund(G)-Direct Plan', B = 'Beta Flexi Cap Fund-Reg(G)', BD = 'Beta Flexi Cap Fund(G)-Direct Plan';
const GD = 'Gamma Flexi Cap Fund(G)-Direct Plan', OWN = 'Delta Flexi Cap Fund(G)-Direct Plan';
const MF: Record<string, PerfRecord> = { [A]: rec(4.4, 6.6, 7.7), [B]: rec(2, 3, 4), [OWN]: rec(5, 8, 9) };
const MF_DIRECT: Record<string, PerfRecord> = { [AD]: rec(4, 6, 7), [BD]: rec(3, 5, 6), [GD]: rec(1, 2, 9), [OWN]: rec(5, 8, 9) };
const src = (directDay = OCT31, regular = MF): PerformanceSources => ({
  MF: regular, MF_DIRECT, PMS: null, AIF: null, SIF: null, STOCK: null, BENCH: { nifty500: { name: 'Nifty 500 - TRI', r: { '1Y': 5, '3Y': 7, '5Y': 8 } } },
  asOn: { MF: day(OCT31), MF_DIRECT: day(directDay), BENCH: day(OCT31) }, rules: RULES,
});
const h = (id: string, name: string, cmv: number, key: string | null): Holding => ({
  id, instrumentName: name, product: 'Mutual Funds', assetClass: 'Equity', categoryLabel: 'Flexi Cap Fund', inclusion: { status: 'included' }, clientId: 'c1', clientLabel: null,
  cmv: { kind: 'value', v: cmv, unit: 'cr', prov: { sources: [], method: 't' } },
  instrument: key ? { productClass: 'MF', nameKey: name, vendorKey: key, resolution: { method: 'vendor-key', confidence: 'exact' } } : null,
}) as unknown as Holding;
const run = (H: Holding[], s = src()): PerformanceResult => computePerformance(H, s, { fundSources: [{ source: 'embedded-mf-monitor', plans: { regular: { asOn: s.asOn.MF!, funds: s.MF as never }, direct: { asOn: s.asOn.MF_DIRECT!, funds: s.MF_DIRECT as never } } }] });
const three = (r: Partial<Record<'1Y' | '3Y' | '5Y', Value<number>>>): Array<number | null> => (['1Y', '3Y', '5Y'] as const).map((t) => (r[t]?.kind === 'value' ? r[t].v : null));
const rowOf = (p: PerformanceResult, id: string, list: 'regular' | 'direct' = 'regular'): FundRow => p[list]!.flatMap((b) => b.groups.flatMap((g) => g.funds)).find((f) => f.holdingIds.includes(id as never))!;

describe('CR-0077: a Direct plan the plan buys is read at its own figures', () => {
  const H = [h('switch', AD, 3, AD), h('new', BD, 1, BD), h('reg', B, 2, B), h('held', 'Alpha Flexi Cap Fund - Direct Plan - Growth', 4, A)];
  const p = run(H);
  test('the one plan decision: bought and held Direct plans at their Direct record, a Regular plan at its own', () => {
    assert.deepEqual(p.planReads, { switch: { plan: 'direct', key: AD }, new: { plan: 'direct', key: BD }, reg: { plan: 'regular', key: B }, held: { plan: 'direct', key: AD } });
  });
  test('the tables: its own row in each list, and the held one as before', () => {
    for (const list of ['regular', 'direct'] as const) {
      assert.deepEqual(three(rowOf(p, 'switch', list).r), [4, 6, 7], list);
      assert.deepEqual(three(rowOf(p, 'new', list).r), [3, 5, 6], list);
      assert.equal(rowOf(p, 'switch', list).plan, 'direct');
    }
    assert.deepEqual(three(rowOf(p, 'reg').r), [2, 3, 4]);
    assert.deepEqual(three(rowOf(p, 'held').r), [4.4, 6.6, 7.7], 'a held Direct plan stands at the Regular figures in the Regular list, marked (CR-0036)');
    assert.equal(rowOf(p, 'held').heldDirect, true);
    assert.equal(rowOf(p, 'switch').bench?.name, 'Nifty 500 - TRI');
  });
  test('E-147 and Portfolio Quants: 3Y (3x6 + 1x5 + 2x3 + 4x6) / 10 = 5.3 and 5Y (21 + 6 + 8 + 28) / 10 = 6.3, all of the value covered', () => {
    const q = portfolioQuants(H, p, { scope: 'family' as never, perfCoversMore: true });
    for (const [t, m, want] of [['3y', 'r3y', 5.3], ['5y', 'r5y', 6.3]] as const) {
      const e = p.weighted![0]!.byTenor[t], v = q.total.metrics[m];
      assert.ok(e.figure?.value.kind === 'value' && Math.abs(e.figure.value.v - want) < 1e-9, `E-147 ${t}`);
      assert.ok(v.kind === 'value' && Math.abs(v.v - want) < 1e-9 && (v.coverage ?? 1) === 1, `quants ${t}`);
    }
  });
  test('the table says whose figures they are, with their date when it is not the table\'s', () => {
    const notes = (r: PerformanceResult): string[] => buildPerformanceVM(r, 'regular', { deck: true }).buckets.flatMap((b) => b.notes);
    assert.ok(notes(run([H[0]!])).some((n) => /^\u2020 1 scheme is in the Direct plan: the figures are that plan's\.$/.test(n)), notes(run([H[0]!])).join(' | '));
    assert.ok(notes(run([H[0]!, H[1]!], src(OCT31 - 31))).some((n) => n === "\u2020 2 schemes are in the Direct plan: the figures are that plan's, as on 30 Sep 2026."));
    assert.equal(notes(run([H[2]!, H[3]!])).some((n) => n.startsWith('\u2020')), false);
  });
  test('a scheme with a Direct record alone has it; the 12-scheme kind the Regular block carries reads as before', () => {
    const r = run([h('g', GD, 1, GD), h('d', OWN, 1, OWN)]);
    assert.deepEqual(three(rowOf(r, 'g').r), [1, 2, 9]);
    assert.deepEqual([r.planReads!.d, rowOf(r, 'd').plan], [{ plan: 'regular', key: OWN }, 'single-plan']);
  });
  test('a holding of neither list is never given a figure', () => {
    const r = run([h('x', 'Omega Flexi Cap Fund(G)-Direct Plan', 1, 'Omega Flexi Cap Fund(G)-Direct Plan')]);
    assert.deepEqual(three(rowOf(r, 'x').r), [null, null, null]);
  });
});
