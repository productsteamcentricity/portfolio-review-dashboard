// covers: E-132 BR-7.2 E-147 D-026 Q-20 KI-006 M5
// Portfolio Quants, current (app/src/engine/returns/quants.ts). Known answers (A26 ticket): funds at 50%, 30% and 20%
// of the value with Sharpe 1.0, 0.5 and none give (0.5 x 1.0 + 0.3 x 0.5) / 0.8 = 0.8125 at 80% covered, never 0.65.
// All data synthetic.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { BenchRecord, PerformanceSources, PerfRecord } from '../../../app/src/engine/returns/performance.ts';
import { computePerformance } from '../../../app/src/engine/returns/performance.ts';
import { categoryLabelKey, coverageNote, portfolioQuants } from '../../../app/src/engine/returns/quants.ts';
import type { MfRiskTable } from '../../../app/src/engine/returns/quants.ts';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';

const day = (d: number): Value<DayNumber> => ({ kind: 'value', v: d as DayNumber, unit: 'date', prov: { sources: [], method: 't' } });
const OCT31 = 20757; // 31 Oct 2026
const RULES = parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES'));
let n = 0;
function h(name: string, cmv: number | null, client: string, key: string | null, category = 'Flexi Cap Fund', product = 'Mutual Funds', assetClass = 'Equity'): Holding {
  n += 1;
  return {
    id: `q${n}`, instrumentName: name, product, assetClass, categoryLabel: category, inclusion: { status: 'included' },
    clientId: client, clientLabel: null,
    cmv: cmv === null ? { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'no value in the file' } : { kind: 'value', v: cmv, unit: 'cr', prov: { sources: [], method: 't' } },
    instrument: key ? { productClass: 'MF', nameKey: name, vendorKey: key, resolution: { method: 'name-match', confidence: 'exact' } } : null,
  } as unknown as Holding;
}
const rec = (r: Record<string, number | null>): PerfRecord => ({ aum: 100, inception: '2015-01-01', r });
const MF: Record<string, PerfRecord> = {
  'A Flexi-Reg(G)': rec({ '1Y': 8, '3Y': 12, '5Y': 11 }),
  'B Flexi-Reg(G)': rec({ '1Y': 10, '3Y': 14, '5Y': null }),
  'C Flexi-Reg(G)': rec({ '1Y': 9, '3Y': 10, '5Y': 9 }),
  'D LargeMid-Reg(G)': rec({ '1Y': 7, '3Y': 15, '5Y': 13 }),
  'E Multi-Reg(G)': rec({ '1Y': 6, '3Y': 11, '5Y': 10 }),
};
const BENCH: Record<string, BenchRecord> = {
  nifty500: { name: 'Nifty 500 - TRI', r: { '1Y': 9, '3Y': 13.5, '5Y': 12 } },
  niftylargemidcap250: { name: 'Nifty LargeMidcap 250 - TRI', r: { '1Y': 8, '3Y': 14, '5Y': 13 } },
};
const src = (benchAsOn = OCT31): PerformanceSources => ({
  MF, MF_DIRECT: null, PMS: null, AIF: null, SIF: null, STOCK: null, BENCH,
  asOn: { MF: day(OCT31), BENCH: day(benchAsOn) }, rules: RULES,
});
const RISK: MfRiskTable = {
  rows: { 'A Flexi-Reg(G)': { sharpe: 1.0, alpha: 2 }, 'B Flexi-Reg(G)': { sharpe: 0.5, alpha: null }, 'C Flexi-Reg(G)': { sharpe: null } },
  asOn: day(OCT31),
};
const v = (x: Value<number>): number => (x.kind === 'value' ? x.v : NaN);

describe('E-132 Portfolio Quants', () => {
  const H = [h('A Flexi', 5, 'c1', 'A Flexi-Reg(G)'), h('B Flexi', 3, 'c1', 'B Flexi-Reg(G)'), h('C Flexi', 2, 'c2', 'C Flexi-Reg(G)')];
  const q = portfolioQuants(H, computePerformance(H, src()), { scope: 'family', risk: RISK });

  test('the known answer: Sharpe 1.0, 0.5 and none at 50/30/20 give 0.8125 at 80% covered, never 0.65', () => {
    const s = q.total.metrics.sharpe;
    assert.ok(Math.abs(v(s) - 0.8125) < 1e-12);
    assert.ok(s.kind === 'value' && Math.abs(s.coverage! - 0.8) < 1e-12);
    assert.equal(coverageNote(s), '80.00% of value covered');
    assert.equal(s.kind === 'value' && s.unit, 'ratio');
  });

  test('alpha over the one fund that has it: 2 at 50% covered; returns weighted with coverage, missing never 0', () => {
    assert.ok(Math.abs(v(q.total.metrics.alpha) - 2) < 1e-12);
    assert.ok(q.total.metrics.alpha.kind === 'value' && Math.abs(q.total.metrics.alpha.coverage! - 0.5) < 1e-12);
    assert.ok(Math.abs(v(q.total.metrics.r3y) - (5 * 12 + 3 * 14 + 2 * 10) / 10) < 1e-12);
    assert.ok(Math.abs(v(q.total.metrics.r5y) - (5 * 11 + 2 * 9) / 7) < 1e-12);
    assert.ok(q.total.metrics.r5y.kind === 'value' && Math.abs(q.total.metrics.r5y.coverage! - 0.7) < 1e-12);
    assert.equal(q.total.metrics.sd.kind, 'missing');
  });

  test('funds held, value, share; the category row; source and date per metric group', () => {
    assert.equal(q.total.funds, 3);
    assert.ok(Math.abs(v(q.total.valueCr) - 10) < 1e-12);
    assert.ok(Math.abs(v(q.total.sharePct) - 100) < 1e-12);
    assert.equal(q.rows.length, 1);
    assert.equal(q.rows[0]!.category, 'Flexi Cap Fund');
    assert.deepEqual(q.funds.map((f) => Math.round(v(f.sharePct) * 1e9) / 1e9), [50, 30, 20]);
    assert.equal(q.sources.returns.source, 'MF_PERF');
    assert.equal(q.sources.risk!.source, 'MF_RISK');
    assert.equal(q.total.metrics.sharpe.kind === 'value' && q.total.metrics.sharpe.prov.asOf, '2026-10-31');
  });

  test('score, rank, 3Y Roll and the Nifty 500 overlap are not computed here, each with its reason (D-026, A27)', () => {
    for (const x of [q.total.score, q.total.rank, q.total.roll3y, q.overlapNifty500]) {
      assert.equal(x.kind, 'missing');
      assert.ok(x.kind === 'missing' && x.reason.length > 20);
    }
    assert.ok(q.total.score.kind === 'missing' && /D-026/.test(q.total.score.reason));
  });

  test('no risk table: every ratio missing, never 0', () => {
    const q2 = portfolioQuants(H, computePerformance(H, src()), { scope: 'family', risk: null });
    assert.equal(q2.total.metrics.sharpe.kind, 'missing');
    assert.equal(q2.sources.risk, null);
  });
});

describe('the fund share (the Moderator\'s ruling)', () => {
  test('a fund two clients hold is ONE fund row keyed by the scheme key, value summed', () => {
    const H = [h('A Flexi', 4, 'c1', 'A Flexi-Reg(G)'), h('A Flexi', 1, 'c2', 'A Flexi-Reg(G)'), h('B Flexi', 5, 'c2', 'B Flexi-Reg(G)')];
    const q = portfolioQuants(H, computePerformance(H, src()), { scope: 'family' });
    assert.equal(q.funds.length, 2);
    assert.equal(q.funds[0]!.key, 'A Flexi-Reg(G)');
    assert.equal(q.funds[0]!.holdingIds.length, 2);
    assert.ok(Math.abs(v(q.funds[0]!.valueCr) - 5) < 1e-12);
    assert.ok(Math.abs(v(q.funds[0]!.sharePct) - 50) < 1e-12);
  });

  test('a holding with no value: its fund and every share are not available, never 0, never over a smaller total', () => {
    const H = [h('A Flexi', 5, 'c1', 'A Flexi-Reg(G)'), h('B Flexi', null, 'c1', 'B Flexi-Reg(G)')];
    const q = portfolioQuants(H, computePerformance(H, src()), { scope: 'family' });
    assert.equal(q.funds[1]!.valueCr.kind, 'missing');
    for (const f of q.funds) assert.equal(f.sharePct.kind, 'missing');
    assert.ok(q.funds[0]!.sharePct.kind === 'missing' && /total is not known/.test(q.funds[0]!.sharePct.reason));
    assert.equal(q.total.metrics.r3y.kind, 'missing');
  });

  test('category: as written, case and spaces ignored; different labels on one fund give none', () => {
    assert.equal(categoryLabelKey(' Flexi  Cap Fund'), categoryLabelKey('flexi cap fund'));
    const H = [h('A Flexi', 4, 'c1', 'A Flexi-Reg(G)', 'Flexi Cap Fund'), h('A Flexi', 1, 'c2', 'A Flexi-Reg(G)', 'Flexi Cap')];
    const q = portfolioQuants(H, computePerformance(H, src()), { scope: 'family' });
    assert.equal(q.funds.length, 1);
    assert.equal(q.funds[0]!.category, null);
    assert.match(q.funds[0]!.categoryWhy!, /different category labels/);
  });
});

describe('the fund\'s benchmark', () => {
  test('one row: that row; several: the one the benchmark table names for the category; else not identified', () => {
    const H = [
      h('A Flexi', 5, 'c1', 'A Flexi-Reg(G)', 'Flexi Cap Fund'),
      h('D LargeMid', 3, 'c1', 'D LargeMid-Reg(G)', 'Large & Mid Cap Fund'),
      h('E Multi', 2, 'c1', 'E Multi-Reg(G)', 'Multi Cap Fund'),
    ];
    const q = portfolioQuants(H, computePerformance(H, src()), { scope: 'family' });
    const by = new Map(q.funds.map((f) => [f.key, f.benchmark]));
    assert.equal(by.get('A Flexi-Reg(G)')!.name, 'Nifty 500 - TRI');
    assert.equal(by.get('D LargeMid-Reg(G)')!.name, 'Nifty LargeMidcap 250 - TRI');
    const e = by.get('E Multi-Reg(G)')!;
    assert.equal(e.name, null);
    assert.ok(e.name === null && /benchmark not identified/.test(e.why));
    const single = portfolioQuants([H[0]!], computePerformance([H[0]!], src()), { scope: 'family' });
    assert.equal(single.funds[0]!.benchmark.name, 'Nifty 500 - TRI');
  });

  test('fund and benchmark of different as-on dates: not compared, "dates differ"', () => {
    const H = [h('A Flexi', 5, 'c1', 'A Flexi-Reg(G)')];
    const q = portfolioQuants(H, computePerformance(H, src(OCT31 - 31)), { scope: 'family' });
    const b = q.funds[0]!.benchmark;
    assert.ok(b.name === null && /^dates differ/.test(b.why));
  });
});

describe('direct equity\'s share of equity (PERF-10)', () => {
  test('20 of 100 equity is 20%; no direct equity is 0, a true figure', () => {
    const H = [h('A Flexi', 80, 'c1', 'A Flexi-Reg(G)'), h('Some Share Ltd', 20, 'c1', null, 'Equity', 'Direct Equity')];
    const q = portfolioQuants(H, computePerformance(H, src()), { scope: 'family' });
    assert.ok(Math.abs(v(q.directEquityShareOfEquity) - 20) < 1e-12);
    const q0 = portfolioQuants([H[0]!], computePerformance([H[0]!], src()), { scope: 'family' });
    assert.equal(v(q0.directEquityShareOfEquity), 0);
  });
});
