// covers: E-12 KI-053 (the five-year age gate on Portfolio Quants: NOT BUILT, one pin of today's behaviour)
// The rule (legacy mfaAgeStatus, KI-053), hand-worked for the later piece with as-on 30 Sep 2026, cut-off 30 Sep 2021
// (five years before): inception 2021-09-30 is old enough ("ok"); inception 2021-10-01 is "young"; with no inception
// date and any data, a missing 3Y return makes the fund "young"; with no data at all the age is "unresolved" (never a
// guess that the fund is old enough). None of that is built: portfolioQuants takes no age input and masks no fund, and
// the MF Analysis slides (E-63, C-19) that would show the gate are not built. Those rows are LEFT OUT, not passed.
// The one pin below keeps today's behaviour visible. All data synthetic.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { PerformanceSources, PerfRecord } from '../../../app/src/engine/returns/performance.ts';
import { computePerformance } from '../../../app/src/engine/returns/performance.ts';
import { portfolioQuants } from '../../../app/src/engine/returns/quants.ts';
import type { MfRiskTable } from '../../../app/src/engine/returns/quants.ts';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';

const day = (d: number): Value<DayNumber> => ({ kind: 'value', v: d as DayNumber, unit: 'date', prov: { sources: [], method: 't' } });
const OCT31 = 20757; // 31 Oct 2026 (hand-worked in tests/unit/data/vintage.test.ts)
const RULES = parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES'));
const hold = (id: string, name: string, cmv: number, key: string): Holding => ({
  id, instrumentName: name, product: 'Mutual Funds', assetClass: 'Equity', categoryLabel: 'Flexi Cap Fund', inclusion: { status: 'included' },
  clientId: 'c1', clientLabel: null, cmv: { kind: 'value', v: cmv, unit: 'cr', prov: { sources: [], method: 't' } },
  instrument: { productClass: 'MF', nameKey: name, vendorKey: key, resolution: { method: 'name-match', confidence: 'exact' } },
}) as unknown as Holding;

describe('E-12 five-year age gate: not built', () => {
  test('EXPECTED GAP: a fund with an inception three years before the as-on still adds its Sharpe to the weighted figure', () => {
    // KI-053 wants a fund younger than five years masked: here "Young Flexi" (inception 2023-10-31, exactly 3 years
    // before the as-on) would drop out, leaving "Old Flexi" (inception 2015-01-01) alone: Sharpe 0.5 at 50% covered.
    // Today portfolioQuants has no age gate, so both count: funds at 50% and 50% with Sharpe 1.0 and 0.5 give
    // (0.5 x 1.0 + 0.5 x 0.5) / 1.0 = 0.75 at 100% covered. The pin asserts 0.75, what the code returns today.
    const MF: Record<string, PerfRecord> = {
      'Young Flexi-Reg(G)': { aum: 100, inception: '2023-10-31', r: { '1Y': 8, '3Y': 12, '5Y': null } },
      'Old Flexi-Reg(G)': { aum: 100, inception: '2015-01-01', r: { '1Y': 9, '3Y': 11, '5Y': 10 } },
    };
    const src: PerformanceSources = { MF, MF_DIRECT: null, PMS: null, AIF: null, SIF: null, STOCK: null, BENCH: {}, asOn: { MF: day(OCT31), BENCH: day(OCT31) }, rules: RULES };
    const risk: MfRiskTable = { rows: { 'Young Flexi-Reg(G)': { sharpe: 1.0 }, 'Old Flexi-Reg(G)': { sharpe: 0.5 } }, asOn: day(OCT31) };
    const H = [hold('a1', 'Young Flexi', 5, 'Young Flexi-Reg(G)'), hold('a2', 'Old Flexi', 5, 'Old Flexi-Reg(G)')];
    const q = portfolioQuants(H, computePerformance(H, src), { scope: 'family', risk });
    const s = q.total.metrics.sharpe;
    assert.equal(s.kind, 'value');
    assert.ok(s.kind === 'value' && Math.abs(s.v - 0.75) < 1e-12, 'both funds count today');
    assert.ok(s.kind === 'value' && s.coverage === undefined, 'full coverage: no masking');
    assert.equal(q.total.funds, 2);
  });
});
