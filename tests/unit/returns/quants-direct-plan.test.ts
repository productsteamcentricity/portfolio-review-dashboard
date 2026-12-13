// covers: E-132 E-147 KI-054
// W-108c: Portfolio Quants reads a Direct-plan holding at its Direct plan's figures (CLAUDE.md rule 3, never another
// plan's figure; the owner's item 27 of 7 Dec 2026, "Each holding's own plan"; D128 (3) and D136 (2), the Moderator's
// decisions under the owner's delegation of 10 Dec 2026, he can overturn them). One plan decision (mfPlanRead) is shared
// with E-147 (section 5's weighted table), whose figures the totals here must equal.
// Hand-worked known answers on the fixture monitors' figures: Alpha Flexi Regular 4.40 / 6.60 / 7.70, its Direct twin
// 4.00 / 6.00 / 7.00; Regular 1 Cr and Direct 3 Cr give 1Y (4.40 + 12.00) / 4 = 4.10, 3Y (6.60 + 18.00) / 4 = 6.15,
// 5Y (7.70 + 21.00) / 4 = 7.175. All names invented.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { BenchRecord, PerformanceResult, PerformanceSources, PerfRecord } from '../../../app/src/engine/returns/performance.ts';
import { computePerformance, mfPlanRead } from '../../../app/src/engine/returns/performance.ts';
import type { FundReturnSource } from '../../../app/src/engine/returns/portfolio-returns.ts';
import { portfolioQuants } from '../../../app/src/engine/returns/quants.ts';
import { directTwinIndex } from '../../../app/src/engine/match/rekey.ts';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { displayPct } from '../../../app/src/views/format.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';

const day = (d: number): Value<DayNumber> => ({ kind: 'value', v: d as DayNumber, unit: 'date', prov: { sources: [], method: 't' } });
const OCT31 = 20757; // 31 Oct 2026
const SEP30 = OCT31 - 31;
const RULES = parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES'));
let n = 0;
function h(name: string, cmv: number, client: string, key: string | null, category = 'Flexi Cap Fund', assetClass = 'Equity'): Holding {
  n += 1;
  return {
    id: `d${n}`, instrumentName: name, product: 'Mutual Funds', assetClass, categoryLabel: category, inclusion: { status: 'included' },
    clientId: client, clientLabel: null,
    cmv: { kind: 'value', v: cmv, unit: 'cr', prov: { sources: [], method: 't' } },
    instrument: key ? { productClass: 'MF', nameKey: name, vendorKey: key, resolution: { method: 'name-match', confidence: 'exact' } } : null,
  } as unknown as Holding;
}
const rec = (r: Record<string, number | null>): PerfRecord => ({ aum: 100, inception: '2015-01-01', r });
const AF = 'Alpha Flexi Cap Fund-Reg(G)', AFD = 'Alpha Flexi Cap Fund(G)-Direct Plan';
const ALR = 'Alpha Liquid Fund-Reg(G)', ALD = 'Alpha Liquid Fund(G)-Direct Plan';
const DDO = 'Delta Direct Only Fund(G)-Direct Plan', GDO = 'Gamma Direct Only Fund(G)-Direct Plan';
const MF: Record<string, PerfRecord> = {
  [AF]: rec({ '1Y': 4.4, '3Y': 6.6, '5Y': 7.7 }),
  [ALR]: rec({ '1Y': 6.9, '3Y': null, '5Y': null }),
  [DDO]: rec({ '1Y': 5, '3Y': 8, '5Y': 9 }),
};
const MF_DIRECT: Record<string, PerfRecord> = { [AFD]: rec({ '1Y': 4, '3Y': 6, '5Y': 7 }) };
const BENCH: Record<string, BenchRecord> = { nifty500: { name: 'Nifty 500 - TRI', r: { '1Y': 5, '3Y': 7, '5Y': 8 } } };
const src = (o: { direct?: Record<string, PerfRecord> | null; directAsOn?: number; benchAsOn?: number } = {}): PerformanceSources => ({
  MF, MF_DIRECT: o.direct === undefined ? MF_DIRECT : o.direct, PMS: null, AIF: null, SIF: null, STOCK: null, BENCH,
  asOn: { MF: day(OCT31), MF_DIRECT: day(o.directAsOn ?? OCT31), BENCH: day(o.benchAsOn ?? OCT31) }, rules: RULES,
});
const fundSrc = (s: PerformanceSources): FundReturnSource[] => [{
  source: 'embedded-mf-monitor',
  plans: { regular: { asOn: s.asOn.MF!, funds: s.MF as never }, ...(s.MF_DIRECT ? { direct: { asOn: s.asOn.MF_DIRECT!, funds: s.MF_DIRECT as never } } : {}) },
}];
const perfOf = (H: Holding[], s = src()): PerformanceResult => computePerformance(H, s, { fundSources: fundSrc(s) });
const v = (x: Value<number>): number => (x.kind === 'value' ? x.v : NaN);
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
const txt = (x: Value<number>): string => { const d = displayPct(x); return d.text + (d.marker ?? ''); };

/** Quants' total 3Y and 5Y equal E-147's for the scope: value and coverage within 1e-9 and the printed text. */
function assertEqualsE147(H: Holding[], perf: PerformanceResult, scope: string, perfCoversMore = false): void {
  const q = portfolioQuants(H, perf, { scope: scope as never, perfCoversMore });
  const row = perf.weighted!.find((r) => r.scope === scope)!;
  for (const [t, m] of [['3y', 'r3y'], ['5y', 'r5y']] as const) {
    const e = row.byTenor[t].figure!.value;
    const qv = q.total.metrics[m];
    assert.equal(qv.kind, e.kind, `${scope} ${t}`);
    if (qv.kind === 'value' && e.kind === 'value') {
      assert.ok(near(qv.v, e.v), `${scope} ${t}: ${qv.v} against ${e.v}`);
      assert.ok(near(qv.coverage ?? 1, e.coverage ?? 1), `${scope} ${t} coverage`);
    }
    assert.equal(txt(qv), txt(e), `${scope} ${t} text`);
  }
}

describe('W-108c mfPlanRead: one plan decision for E-147 and Portfolio Quants', () => {
  const ix = directTwinIndex(Object.keys(MF_DIRECT));
  test('a Direct-plan holding at a Regular key reads the Direct twin; with no twin it has no record; a Direct key is read as it is', () => {
    assert.deepEqual(mfPlanRead(h(AFD, 1, 'c1', AF), ix), { plan: 'direct', key: AFD });
    assert.deepEqual(mfPlanRead(h(AFD, 1, 'c1', AF), null), { plan: 'direct-no-record', key: AF });
    assert.deepEqual(mfPlanRead(h(ALD, 1, 'c1', ALR), ix), { plan: 'direct-no-record', key: ALR });
    assert.deepEqual(mfPlanRead(h(AF, 1, 'c1', AF), ix), { plan: 'regular', key: AF });
    assert.deepEqual(mfPlanRead(h(DDO, 1, 'c1', DDO), ix), { plan: 'regular', key: DDO });
    assert.deepEqual(mfPlanRead(h(GDO, 1, 'c1', null), ix), { plan: 'unmatched' });
  });
});

describe('W-108c Portfolio Quants reads each holding at its own plan', () => {
  test('W1 only the Direct plan: one fund at the Direct twin, 4.00 / 6.00 / 7.00, never the Regular 4.40 / 6.60 / 7.70', () => {
    const H = [h(AFD, 3, 'c1', AF)];
    const perf = perfOf(H);
    const q = portfolioQuants(H, perf, { scope: 'family' });
    assert.equal(q.funds.length, 1);
    const f = q.funds[0]!;
    assert.equal(f.key, AFD);
    assert.equal(f.name, AFD);
    assert.deepEqual([v(f.r['1Y']), v(f.r['3Y']), v(f.r['5Y'])], [4, 6, 7]);
    assert.equal(v(f.sharePct), 100);
    assert.equal(f.asOn.kind === 'value' && f.asOn.v, OCT31);
    assert.equal(f.benchmark.name, 'Nifty 500 - TRI');
    assert.deepEqual([v(q.total.metrics.r1y), v(q.total.metrics.r3y), v(q.total.metrics.r5y)], [4, 6, 7]);
    assertEqualsE147(H, perf, 'family');
  });

  test('only the Regular plan: unchanged, 4.40 / 6.60 / 7.70', () => {
    const H = [h(AF, 1, 'c1', AF)];
    const q = portfolioQuants(H, perfOf(H), { scope: 'family' });
    assert.equal(q.funds.length, 1);
    assert.equal(q.funds[0]!.key, AF);
    assert.deepEqual([v(q.funds[0]!.r['1Y']), v(q.funds[0]!.r['3Y']), v(q.funds[0]!.r['5Y'])], [4.4, 6.6, 7.7]);
  });

  test('both plans of one scheme, one client: two funds; 1Y 4.10, 3Y 6.15, 5Y 7.175 (prints 7.18%)', () => {
    const H = [h(AF, 1, 'c1', AF), h(AFD, 3, 'c1', AF)];
    const perf = perfOf(H);
    const q = portfolioQuants(H, perf, { scope: 'family' });
    assert.deepEqual(q.funds.map((f) => [f.key, f.name, v(f.sharePct)]), [[AF, AF, 25], [AFD, AFD, 75]]);
    assert.ok(near(v(q.total.metrics.r1y), 4.1));
    assert.ok(near(v(q.total.metrics.r3y), 6.15));
    assert.ok(near(v(q.total.metrics.r5y), 7.175));
    assert.equal(txt(q.total.metrics.r5y), '7.18%');
    assertEqualsE147(H, perf, 'family');
  });

  test('both plans, two clients (W3): the family two funds at 6.15; each client is told only of its own plan', () => {
    const H = [h(AF, 1, 'c1', AF), h(AFD, 3, 'c2', AF)];
    const perf = perfOf(H);
    assertEqualsE147(H, perf, 'family');
    const one = portfolioQuants(H.filter((x) => x.clientId === 'c1'), perf, { scope: 'client:c1' as never, perfCoversMore: true });
    const two = portfolioQuants(H.filter((x) => x.clientId === 'c2'), perf, { scope: 'client:c2' as never, perfCoversMore: true });
    assert.deepEqual(one.funds.map((f) => [f.key, f.name]), [[AF, AF]]);
    assert.deepEqual(two.funds.map((f) => [f.key, f.name]), [[AFD, AFD]]);
    assert.deepEqual([v(one.total.metrics.r3y), v(two.total.metrics.r3y), v(two.total.metrics.r5y)], [6.6, 6, 7]);
    assertEqualsE147(H.filter((x) => x.clientId === 'c1'), perf, 'client:c1', true);
    assertEqualsE147(H.filter((x) => x.clientId === 'c2'), perf, 'client:c2', true);
  });

  test('a Direct plan with no Direct record (W5b): its own fund with no return, never the Regular 6.90', () => {
    const H = [h(ALD, 0.6, 'c1', ALR, 'Liquid Fund', 'Debt')];
    const perf = perfOf(H);
    const q = portfolioQuants(H, perf, { scope: 'family' });
    assert.equal(q.funds.length, 1);
    const f = q.funds[0]!;
    assert.equal(f.key, `direct-no-record:${ALR}`);
    assert.equal(f.name, ALD);
    for (const t of ['1Y', '3Y', '5Y'] as const) assert.ok(f.r[t].kind === 'missing' && f.r[t].reason === 'no Direct plan of this scheme in the Direct data');
    assert.equal(f.benchmark.name, null);
    assert.equal(v(f.sharePct), 100);
    assert.ok(q.total.metrics.r1y.kind === 'missing' && /no fund of the row has the figure/.test(q.total.metrics.r1y.reason));
  });

  test('W5: that Direct 0.6 Cr (client One) and the Regular 0.4 Cr (client Two): Direct 60% with no return, Regular 40% at 6.90', () => {
    const H = [h(ALD, 0.6, 'c1', ALR, 'Liquid Fund', 'Debt'), h(ALR, 0.4, 'c2', ALR, 'Liquid Fund', 'Debt')];
    const perf = perfOf(H);
    const q = portfolioQuants(H, perf, { scope: 'family' });
    assert.deepEqual(q.funds.map((f) => [f.key, f.name, Math.round(v(f.sharePct) * 100) / 100]), [[`direct-no-record:${ALR}`, ALD, 60], [ALR, ALR, 40]]);
    const r1 = q.total.metrics.r1y;
    assert.ok(r1.kind === 'value' && near(r1.v, 6.9) && near(r1.coverage!, 0.4));
    const two = portfolioQuants([H[1]!], perf, { scope: 'client:c2' as never, perfCoversMore: true });
    assert.deepEqual(two.funds.map((f) => f.name), [ALR]);
    const one = portfolioQuants([H[0]!], perf, { scope: 'client:c1' as never, perfCoversMore: true });
    assert.deepEqual(one.funds.map((f) => f.name), [ALD]);
    assert.equal(one.funds[0]!.r['1Y'].kind, 'missing');
  });

  test('W6: a Direct plan whose Regular twin has no record is unmatched in both readers: 1 of 2 funds without a return, 33.33% covered', () => {
    const H = [h(GDO, 2, 'c1', null), h(AF, 1, 'c2', AF)];
    const perf = perfOf(H);
    const q = portfolioQuants(H, perf, { scope: 'family' });
    assert.equal(q.funds.length, 2);
    assert.equal(q.funds.filter((f) => f.r['3Y'].kind === 'missing').length, 1);
    const r3 = q.total.metrics.r3y;
    assert.ok(r3.kind === 'value' && near(r3.coverage!, 1 / 3));
    assert.equal(perf.planReads![H[0]!.id]!.plan, 'unmatched');
    assertEqualsE147(H, perf, 'family');
  });

  test('a key that itself names a Direct plan (a Direct-only scheme of the Regular block) is read as it is', () => {
    const H = [h(DDO, 1, 'c1', DDO)];
    const perf = perfOf(H);
    const q = portfolioQuants(H, perf, { scope: 'family' });
    assert.deepEqual([q.funds[0]!.key, v(q.funds[0]!.r['3Y'])], [DDO, 8]);
    assertEqualsE147(H, perf, 'family');
  });

  test('no Direct table at all (perf.direct null): a Direct-plan holding has no record, never the Regular figure', () => {
    const H = [h(AFD, 3, 'c1', AF), h(AF, 1, 'c1', AF)];
    const s = src({ direct: null });
    const perf = perfOf(H, s);
    assert.equal(perf.direct, null);
    const q = portfolioQuants(H, perf, { scope: 'family' });
    assert.deepEqual(q.funds.map((f) => f.key), [`direct-no-record:${AF}`, AF]);
    const r3 = q.total.metrics.r3y;
    assert.ok(r3.kind === 'value' && near(r3.v, 6.6) && near(r3.coverage!, 0.25));
    assertEqualsE147(H, perf, 'family');
  });

  test('amendment 6 (a): the Regular data alone, a Direct table without the twin: direct-no-record, 25.00% covered, E-147 agrees', () => {
    const H = [h(AF, 1, 'c1', AF), h(AFD, 3, 'c2', AF)];
    const s = src({ direct: { 'Omega Other Fund(G)-Direct Plan': rec({ '1Y': 1, '3Y': 1, '5Y': 1 }) } });
    const perf = perfOf(H, s);
    assert.equal(perf.planReads![H[1]!.id]!.plan, 'direct-no-record');
    const q = portfolioQuants(H, perf, { scope: 'family' });
    const r3 = q.total.metrics.r3y;
    assert.ok(r3.kind === 'value' && near(r3.v, 6.6) && near(r3.coverage!, 0.25));
    assertEqualsE147(H, perf, 'family');
  });

  test('amendment 6 (b): a direct read with no perf.direct row of that twin is its own fund with no return; E-147 then differs, named here', () => {
    // only possible when E-147's Direct table and MF_DIRECT are different objects; the store gives both the same table
    const H = [h(AFD, 3, 'c1', AF)];
    const s = src({ direct: { 'Omega Other Fund(G)-Direct Plan': rec({ '1Y': 1, '3Y': 1, '5Y': 1 }) } });
    const perf = computePerformance(H, s, { fundSources: fundSrc(src()) });
    assert.deepEqual(perf.planReads![H[0]!.id], { plan: 'direct', key: AFD });
    const q = portfolioQuants(H, perf, { scope: 'family' });
    assert.equal(q.funds[0]!.key, `direct-no-record:${AF}`);
    assert.equal(q.funds[0]!.r['3Y'].kind, 'missing');
    assert.equal(q.total.metrics.r3y.kind, 'missing');
    // the difference: E-147 reads the twin in its own Direct table (6.00%); Quants refuses a figure perf.direct does not carry
    assert.equal(v(perf.weighted![0]!.byTenor['3y'].figure!.value), 6);
  });

  test('a Direct table dated apart from the benchmarks: the Direct fund gives "dates differ"; the Regular fund is compared', () => {
    const H = [h(AF, 1, 'c1', AF), h(AFD, 3, 'c1', AF)];
    const q = portfolioQuants(H, perfOf(H, src({ directAsOn: SEP30 })), { scope: 'family' });
    const [reg, dir] = q.funds;
    assert.equal(reg!.benchmark.name, 'Nifty 500 - TRI');
    assert.equal(dir!.benchmark.name, null);
    assert.ok(dir!.benchmark.name === null && /^dates differ/.test(dir!.benchmark.why));
    assert.equal(dir!.asOn.kind === 'value' && dir!.asOn.v, SEP30);
  });

  test('amendment 5: a result with no planReads (built by hand) reads the Regular list\'s rows as they are', () => {
    const H = [h(AFD, 3, 'c1', AF)];
    const perf = perfOf(H);
    const { planReads: _drop, ...hand } = perf;
    const q = portfolioQuants(H, hand as PerformanceResult, { scope: 'family' });
    // re-pinned by W-150: the Regular list's row of a Direct-plan holding is now its own row at its Direct figures (was
    // the Regular row, AF 6.6), so a result with no planReads reads that row as it is
    assert.deepEqual([q.funds[0]!.key, v(q.funds[0]!.r['3Y'])], [AFD, 6]);
  });

  test('a missing market value: quants makes the weights missing with the reason (the one exception to the E-147 equality)', () => {
    const H = [h(AFD, 3, 'c1', AF), { ...h(AF, 1, 'c1', AF), cmv: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'no value in the file' } } as Holding];
    const q = portfolioQuants(H, perfOf(H), { scope: 'family' });
    assert.ok(q.total.metrics.r3y.kind === 'missing' && /weights are not known/.test(q.total.metrics.r3y.reason));
  });
});
