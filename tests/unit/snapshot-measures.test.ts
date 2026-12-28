// covers: E-114
// CR-0057: the Review Snapshot's weighted figures are those of views/weighted-analytics.ts (Portfolio Analytics), now and after the plan.
// The rolling return is never the trailing one. Figures by hand from an invented book.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../app/src/model/holding.ts';
import type { AssetAllocation } from '../../app/src/model/review.ts';
import type { AfterPlan } from '../../app/src/views/rebalancing-after.ts';
import { enough, LABELS, returnOf, weightedMeasures, type WeightedFigure } from '../../app/src/views/snapshot-measures.ts';
import { RETURN_LABEL, SHARPE_LABEL, weightedBeforeAfter, type AnalyticsSources, type WeightedFigures } from '../../app/src/views/weighted-analytics.ts';

const hold = (id: string, name: string, cr: number, asset = 'Equity', cat = 'Flexi Cap Fund'): Holding => ({
  id, instrumentName: name, product: 'Mutual Fund', assetClass: asset, categoryLabel: cat, cmv: { kind: 'value', v: cr }, inclusion: { status: 'included' }, isin: null, instrument: { vendorKey: name, productClass: 'MF', resolution: { confidence: 'exact' } },
} as unknown as Holding);
const assetsOf = (hs: readonly Holding[]): AssetAllocation => ({ assets: ['Equity', 'Debt'].map((a) => ({ asset: a, line: { label: a, holdingIds: hs.filter((h) => h.assetClass === a).map((h) => h.id) } })) } as unknown as AssetAllocation);
const near = (a: number | undefined, b: number): void => assert.ok(a !== undefined && Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

const NOW = [hold('a', 'Alpha Flexi Fund', 3), hold('b', 'Beta Mid Fund', 1, 'Equity', 'Mid Cap Fund'), hold('c', 'Gamma Small Fund', 4, 'Equity', 'Small Cap Fund'), hold('d', 'Omega Liquid Fund', 2, 'Debt', 'Liquid Fund')];
const THEN = [hold('a', 'Alpha Flexi Fund', 1), hold('b', 'Beta Mid Fund', 7, 'Equity', 'Mid Cap Fund'), hold('d', 'Omega Liquid Fund', 2, 'Debt', 'Liquid Fund')];
// Gamma has no record; Beta has no rolling return
const mfa = {
  risk: { 'Alpha Flexi Fund': { cat: 'Flexi Cap', sharpe: 0.8, dc: 90, r3y: 0.12 }, 'Beta Mid Fund': { cat: 'Mid Cap', sharpe: 1.2, dc: 80 } }, benchmarks: null, riskDate: '30 Sep 2026',
  inception: Object.fromEntries(['Alpha Flexi Fund', 'Beta Mid Fund', 'Gamma Small Fund'].map((n) => [n, { inception: '2010-01-01' }])),
} as unknown as NonNullable<AnalyticsSources['mfa']>;
const sources = (): AnalyticsSources => ({ review: { holdings: NOW, assets: assetsOf(NOW) }, performance: null, lookthrough: null, indexProxies: null, mfa });
const plan = { outcome: { after: THEN, changes: [{ holdingId: 'a', before: 3e9, after: 1e9 }, { holdingId: 'b', before: 1e9, after: 7e9 }, { holdingId: 'c', before: 4e9, after: 0 }] }, assets: assetsOf(THEN), performance: null, postScope: null } as unknown as AfterPlan;
/** Each figure of a side that is not the one the analytics print. */
const unlike = (side: Record<string, WeightedFigure | null>, m: WeightedFigures): string[] => (['roll3y', 'sharpe', 'dc'] as const).filter((k) => side[k]?.v !== m[k]?.v || side[k]?.covered !== m[k]?.covered);

describe('the Snapshot reads the figures of Portfolio Analytics', () => {
  test('by hand, over what has the figure, with the share of the value and of the equity mutual funds', () => {
    const { before, after } = weightedMeasures(sources(), null, null);
    assert.equal(after, null);
    near(before.sharpe!.v, (3 * 0.8 + 1.2) / 4); near(before.sharpe!.covered, 0.4); near(before.sharpe!.ofFunds, 0.5);
    near(before.roll3y!.v, 12); near(before.roll3y!.covered, 0.3); near(before.roll3y!.ofFunds, 3 / 8);
    // half of the equity mutual funds is enough, three eighths are not (D392)
    assert.deepEqual([enough(before.sharpe) !== null, enough(before.roll3y)], [true, null]);
  });
  test('an ETF held as such is no equity mutual fund of that share: MF Analysis has no figure for one', () => {
    const etf = { ...hold('e', 'Sample Index ETF', 8, 'Equity', 'Index Funds - ETF'), product: 'ETF', productLabel: 'ETF' } as Holding, all = [...NOW, etf], inp = { ...sources(), review: { holdings: all, assets: assetsOf(all) } };
    const s = weightedMeasures(inp, null, null).before.sharpe!;
    near(s.ofFunds, 0.5); near(s.covered, 4 / 18);
  });
  test('the same figures before and after the plan; the check fails on the trailing return in place of the rolling one', () => {
    const inp = sources(), m = weightedMeasures(inp, null, plan), a = weightedBeforeAfter(inp, plan);
    assert.deepEqual([unlike(m.before, a.before.a.total.m), unlike(m.after!, a.after!.a.total.m)], [[], []]);
    near(m.after!.sharpe!.v, (0.8 + 7 * 1.2) / 8); near(m.after!.sharpe!.ofFunds, 1);
    const trailing = { v: 14.2, covered: 0.9 }, total = { ...a.before.a.total.m, r3y: trailing };
    assert.deepEqual(unlike({ ...m.before, roll3y: { ...total.r3y, ofFunds: 1 } }, total), ['roll3y']);
  });
  test('some of the holdings: a scope of the review, and the funds a plan takes nothing from', () => {
    near(weightedMeasures(sources(), new Set(['b', 'c']), null).before.sharpe!.v, 1.2);
    near(returnOf(sources(), new Set(['a', 'd']))!.ofFunds, 1);
    assert.equal(returnOf(sources(), new Set(['b'])), null);
  });
  test('no fund data: no figure, never a zero; one name for a figure', () => {
    const none = { roll3y: null, sharpe: null, dc: null };
    assert.deepEqual(weightedMeasures({ ...sources(), review: { holdings: [], assets: assetsOf([]) }, mfa: undefined } as never, null, null), { before: none, after: null });
    assert.deepEqual([LABELS.roll3y, LABELS.sharpe], [RETURN_LABEL.roll3y, SHARPE_LABEL]);
    assert.deepEqual([SHARPE_LABEL, RETURN_LABEL.roll3y], ['3Y Sharpe ratio (weighted)', '3Y rolling return (weighted)']);
  });
});
