// covers: E-132 PERF-07 KI-054
// W-108d: the fund record says its scheme and the plan its figures are read at, and two funds of ONE scheme are never a
// PERF-07 pair (D146 of Set 62, D153 (1) and (2) of Set 69 and D154 of Set 70: the Moderator's decisions under the
// owner's delegation of 10 Dec 2026, he can overturn them; ticket check 28, amendments 1 to 3 and 5).
// `scheme` is the holding's own matcher key (h.instrument.vendorKey), never the performance row's key: since W-150 a
// Direct-plan holding has its own Regular-list row keyed by its Direct twin. `plan` is the plan the figures are READ AT
// (mfPlanRead): a Direct-only scheme of the Regular block reads 'regular'; it is not the plan held.
// Hand-worked: Alpha Flexi Regular 3Y 6.60, its Direct twin 10.00 (3.40 pp apart, the bar is 3), Beta Flexi Regular 3.00,
// benchmark 8.00. All names invented.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { BenchRecord, PerformanceResult, PerformanceSources, PerfRecord } from '../../../app/src/engine/returns/performance.ts';
import { computePerformance } from '../../../app/src/engine/returns/performance.ts';
import type { FundReturnSource } from '../../../app/src/engine/returns/portfolio-returns.ts';
import { portfolioQuants } from '../../../app/src/engine/returns/quants.ts';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { returnsMetricsOf } from '../../../app/src/observations/adapter.ts';
import { evaluateRules, type AnyRule } from '../../../app/src/observations/framework.ts';
import { PERF_07 } from '../../../app/src/observations/rules/perf-07.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';

const day = (d: number): Value<DayNumber> => ({ kind: 'value', v: d as DayNumber, unit: 'date', prov: { sources: [], method: 't' } });
const OCT31 = 20757;
const RULES = parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES'));
let n = 0;
function h(name: string, cmv: number, client: string, key: string | null): Holding {
  n += 1;
  return {
    id: `s${n}`, instrumentName: name, product: 'Mutual Funds', assetClass: 'Equity', categoryLabel: 'Flexi Cap Fund', inclusion: { status: 'included' },
    clientId: client, clientLabel: null,
    cmv: { kind: 'value', v: cmv, unit: 'cr', prov: { sources: [], method: 't' } },
    instrument: key ? { productClass: 'MF', nameKey: name, vendorKey: key, resolution: { method: 'name-match', confidence: 'exact' } } : null,
  } as unknown as Holding;
}
const rec = (r: Record<string, number | null>): PerfRecord => ({ aum: 100, inception: '2015-01-01', r });
const AF = 'Alpha Flexi Cap Fund-Reg(G)', AFD = 'Alpha Flexi Cap Fund(G)-Direct Plan';
const BF = 'Beta Flexi Cap Fund-Reg(G)', BFD = 'Beta Flexi Cap Fund(G)-Direct Plan';
const DDO = 'Delta Flexi Cap Fund(G)-Direct Plan';
const MF: Record<string, PerfRecord> = {
  [AF]: rec({ '1Y': 4.4, '3Y': 6.6, '5Y': 7.7 }), [BF]: rec({ '1Y': 2, '3Y': 3, '5Y': 4 }), [DDO]: rec({ '1Y': 5, '3Y': 10, '5Y': 9 }),
};
const MF_DIRECT: Record<string, PerfRecord> = { [AFD]: rec({ '1Y': 4, '3Y': 10, '5Y': 7 }) };
const BENCH: Record<string, BenchRecord> = { nifty500: { name: 'Nifty 500 - TRI', r: { '1Y': 5, '3Y': 8, '5Y': 8 } } };
const src = (direct: Record<string, PerfRecord> | null = MF_DIRECT): PerformanceSources => ({
  MF, MF_DIRECT: direct, PMS: null, AIF: null, SIF: null, STOCK: null, BENCH,
  asOn: { MF: day(OCT31), MF_DIRECT: day(OCT31), BENCH: day(OCT31) }, rules: RULES,
});
const fundSrc = (s: PerformanceSources): FundReturnSource[] => [{
  source: 'embedded-mf-monitor',
  plans: { regular: { asOn: s.asOn.MF!, funds: s.MF as never }, ...(s.MF_DIRECT ? { direct: { asOn: s.asOn.MF_DIRECT!, funds: s.MF_DIRECT as never } } : {}) },
}];
const perfOf = (H: Holding[], s = src()): PerformanceResult => computePerformance(H, s, { fundSources: fundSrc(s) });
const r3 = (x: Value<number>): number | null => (x.kind === 'value' ? x.v : null);
const recordOf = (H: Holding[], perf = perfOf(H)) => portfolioQuants(H, perf, { scope: 'family' }).funds.map((f) => [f.name, f.key, f.scheme, f.plan, r3(f.r['3Y'])]);
const RULE_SET: AnyRule[] = [PERF_07];
/** PERF-07 on the quants of `H` through the real adapter (returnsMetricsOf): fired, the weak funds, the affected share. */
function perf07(H: Holding[], perf = perfOf(H)): { fired: boolean; weak: string; share: number | null } {
  const quants = portfolioQuants(H, perf, { scope: 'family' });
  const metrics = returnsMetricsOf({ quants, mfR3y: null, deR3y: null }, 'family');
  const out = evaluateRules(RULE_SET, { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics } as never);
  const o = out.results.flatMap((x) => (x.kind === 'fired' && x.ruleId === 'PERF-07' ? x.observations : []));
  return { fired: o.length > 0, weak: o.map((x) => `${x.fills?.weak_list ?? ''} | ${x.fills?.strong_list ?? ''}`).join(' / '), share: o[0]?.affectedShare ?? null };
}

describe('W-108d the fund record: scheme from the holding\'s matcher key, plan as read (mfPlanRead)', () => {
  test('each branch: Regular, Direct at its twin, Direct with no Direct record, a Direct-only scheme, unmatched', () => {
    assert.deepEqual(recordOf([h(AF, 3, 'c1', AF), h(AFD, 1, 'c1', AF)]), [
      [AF, AF, AF, 'regular', 6.6],
      [AFD, AFD, AF, 'direct', 10],
    ]);
    assert.deepEqual(recordOf([h(AF, 3, 'c1', AF), h(AFD, 1, 'c1', AF)], perfOf([h(AF, 3, 'c1', AF), h(AFD, 1, 'c1', AF)], src(null))).map((r) => r.slice(1, 4)), [
      [AF, AF, 'regular'],
      [`direct-no-record:${AF}`, AF, 'direct-no-record'],
    ]);
    // a Direct-only scheme of the Regular block is its own scheme, read at its own (Regular-block) figure: plan 'regular'
    assert.deepEqual(recordOf([h(DDO, 1, 'c1', DDO)]), [[DDO, DDO, DDO, 'regular', 10]]);
    assert.deepEqual(recordOf([h('Orion Invented Fund-Reg(G)', 1, 'c1', null)]).map((r) => r.slice(1, 4)), [
      ['name:Orion Invented Fund-Reg(G)', 'name:Orion Invented Fund-Reg(G)', 'unmatched'],
    ]);
  });

  test('amendment 2: the Regular list in W-150\'s shape (the Direct holding on its own row, row.key = the twin) gives scheme = the Regular key', () => {
    const H = [h(AF, 3, 'c1', AF), h(AFD, 1, 'c1', AF)];
    const perf = perfOf(H);
    const rows = perf.regular.flatMap((b) => b.groups.flatMap((g) => g.funds));
    assert.deepEqual(rows.map((r) => [r.key, r.holdingIds.length]), [[AF, 1], [AFD, 1]], 'the base is W-150\'s shape');
    // the same result made by hand without planReads (every row read as it stands): the twin row keeps its own key and the
    // scheme is still the holding's matcher key, so the two plans stay one scheme; plan as read: 'regular' (no read given)
    const { planReads: _drop, ...hand } = perf;
    assert.deepEqual(recordOf(H, hand as PerformanceResult).map((r) => r.slice(1, 4)), [[AF, AF, 'regular'], [AFD, AF, 'regular']]);
    assert.deepEqual(perf07(H, hand as PerformanceResult), { fired: false, weak: '', share: null });
  });

  test('books with no Direct-plan holding: every fund has scheme === key (the adapter adds nothing to their rows)', () => {
    const q = portfolioQuants([h(AF, 3, 'c1', AF), h(BF, 1, 'c2', BF)], perfOf([h(AF, 3, 'c1', AF), h(BF, 1, 'c2', BF)]), { scope: 'family' });
    assert.ok(q.funds.every((f) => f.scheme === f.key && f.plan === 'regular'));
    const rows = (returnsMetricsOf({ quants: q, mfR3y: null, deR3y: null }, 'family')['perf.byFund'] as { v: object[] }).v;
    assert.ok(rows.every((r) => !('scheme' in r)));
  });
});

describe('W-108d PERF-07: two funds of one scheme are never a pair (ticket check 28, amendment 5)', () => {
  test('P1: the Regular plan and its own Direct plan alone: silent (before W-108d it fired, share 0.75)', () => {
    assert.deepEqual(perf07([h(AF, 3, 'c1', AF), h(AFD, 1, 'c1', AF)]), { fired: false, weak: '', share: null });
  });
  test('P3: with another scheme in the category, only the pair with the OTHER scheme fires', () => {
    const r = perf07([h(AF, 3, 'c1', AF), h(AFD, 1, 'c1', AF), h(BF, 2, 'c1', BF)]);
    assert.equal(r.fired, true);
    assert.equal(r.weak, `${BF} | ${AFD}`, "weak_list | strong_list");
    assert.ok(Math.abs(r.share! - 2 / 6) < 1e-9, `share ${r.share}`);
  });
  test('a Regular fund beside ANOTHER scheme\'s Direct plan stays a pair (D153 (2))', () => {
    const r = perf07([h(BF, 3, 'c1', BF), h(AFD, 1, 'c1', AF)]);
    assert.equal(r.weak, `${BF} | ${AFD}`, "weak_list | strong_list");
  });
  test('the rule alone: rows of one scheme (same `scheme`) never pair; rows with no `scheme` pair by key as before', () => {
    const run = (funds: Array<{ key: string; scheme?: string; r3y: number; pct: number }>) => evaluateRules(RULE_SET, {
      scopeKey: 'family', mode: 'RO', asOf: '2026-10-31',
      metrics: {
        'perf.byFund': figure(funds.map((f) => ({ key: f.key, name: f.key, category: 'Flexi Cap Fund', bench: 'Nifty 500 - TRI', r3y: f.r3y, bm3y: 8, ...(f.scheme ? { scheme: f.scheme } : {}) }))),
        'quants.fundShare': figure(funds.map((f) => ({ key: f.key, pct: f.pct }))),
      },
    } as never).results.filter((o) => o.ruleId === 'PERF-07' && o.kind === 'fired').length;
    assert.equal(run([{ key: AF, r3y: 6.6, pct: 75 }, { key: AFD, scheme: AF, r3y: 10, pct: 25 }]), 0);
    assert.equal(run([{ key: AF, r3y: 6.6, pct: 75 }, { key: BFD, scheme: BF, r3y: 10, pct: 25 }]), 1);
    assert.equal(run([{ key: AF, r3y: 6.6, pct: 75 }, { key: AFD, r3y: 10, pct: 25 }]), 1);
  });
});
