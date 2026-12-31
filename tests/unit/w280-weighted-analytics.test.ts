// covers: AC-20 PERF-06
// CR-0052: the value-weighted analytics by hand on made-up holdings, the rules of the sentences and of the short reasons, and the lines
// of the slides' tables.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../app/src/model/holding.ts';
import type { AssetAllocation } from '../../app/src/model/review.ts';
import type { ScenarioRow, ScenarioTotals } from '../../app/src/model/scenario.ts';
import type { AppliedOutcome } from '../../app/src/views/rebalancing-after.ts';
import { COVERAGE_GAP, isDirectPlan, planMoves, RETURN_LABEL, schemeKey, weightedAnalytics, WEIGHTED_METRICS, type AnalyticsRow, type AnalyticsSide, type WeightedFigures } from '../../app/src/views/weighted-analytics.ts';
import { ALPHA_LEAST, changeParagraphs, compositionRows, currentParagraphs, JUDGED_LEAST, MATERIAL_CUT, MATERIAL_SHIFT, SAME_FUND, SHARPE_GAP, WHY_TAX_WHERE, whyParagraphs, type WhyTax } from '../../app/src/commentary/rebalancing-analytics.ts';
import { PLAN_TAX } from '../../app/src/views/plan-tax-vm.ts'; // CR-0063
import { C27_TITLE } from '../../app/src/exports/pptx/components/C-27-rebalancing.ts';
import { noShareReason } from '../../app/src/views/no-share.ts';
import { shortReason, STRONGER_SHARPE } from '../../app/src/commentary/short-reasons.ts';
import { c54CategoryLines, c54FundHeading, c54FundLines, c54Footnote, c54Tiles } from '../../app/src/exports/pptx/components/C-54-weighted-analytics.ts';
import { c55Lines } from '../../app/src/exports/pptx/components/C-55-rebalance-why.ts';
import { rebalancingAnalyticsHeads, rebalancingAnalyticsRows } from '../../app/src/exports/xlsx/sheets/rebalancing-analytics.ts';
import { fitTable } from '../../app/src/exports/pptx/fit.ts';
import { deckFootnote } from '../../app/src/exports/pptx/deck-notes.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import type { EquityNet } from '../../app/src/commentary/net-equity.ts';

type H = { id: string; name: string; cr: number; asset?: string; product?: string; cat?: string; key?: string };
const hold = (x: H): Holding => ({
  id: x.id, instrumentName: x.name, product: x.product ?? 'Mutual Fund', assetClass: x.asset ?? 'Equity', categoryLabel: x.cat ?? 'Flexi Cap Fund', cmv: { kind: 'value', v: x.cr },
  inclusion: { status: 'included' }, isin: null, instrument: x.key ? { vendorKey: x.key, productClass: 'MF' } : null,
} as unknown as Holding);
const assetsOf = (hs: readonly Holding[]): AssetAllocation => ({
  assets: ['Equity', 'Debt'].filter((a) => hs.some((h) => h.assetClass === a)).map((a) => ({ asset: a, line: { label: a, holdingIds: hs.filter((h) => h.assetClass === a).map((h) => h.id) } })),
} as unknown as AssetAllocation);
const near = (a: number, b: number): void => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

const BOOK = [
  hold({ id: 'a1', name: 'Alpha Flexi Fund', cr: 3, key: 'A' }), hold({ id: 'a2', name: 'Alpha Flexi Fund', cr: 1, key: 'A' }),
  hold({ id: 'b', name: 'Beta Mid Fund', cr: 4, cat: 'Mid Cap Fund', key: 'B' }), hold({ id: 'c', name: 'Gamma Mid Fund', cr: 2, cat: 'Mid Cap Fund' }),
  hold({ id: 'p', name: 'Delta Strategy', cr: 5, product: 'PMS' }), hold({ id: 'd', name: 'Omega Liquid Fund', cr: 5, asset: 'Debt', cat: 'Liquid Fund' }),
];
const SCORES = new Map([['A', 60], ['B', 30]]);

describe('a total that cancels, and a line below zero', () => {
  const key = (a: string) => ({ key: a, name: `${a} Fund` });
  const totalled = (v: number): AssetAllocation => ({ assets: [], total: { cmv: { kind: 'value', v } } } as unknown as AssetAllocation);
  test('+10, +20 and -30 lakh: no share and no weighted figure, in no line and of no fund', () => {
    assert.notEqual(0.1 + 0.2 - 0.3, 0, 'floating point leaves a remainder');
    for (const [x, y, z] of [[0.1, 0.2, -0.3], [0.1, 0.2, -0.5]] as const) {
      const hs = [hold({ id: 'x', cr: x, ...key('A') }), hold({ id: 'y', cr: y, ...key('B'), cat: 'Mid Cap Fund' }), hold({ id: 'z', cr: z, asset: 'Debt', cat: 'Liquid Fund', ...key('C') })];
      const w = weightedAnalytics({ holdings: hs, assets: assetsOf(hs), performance: null, scores: new Map([['A', 60], ['B', 30], ['C', 20]]) });
      for (const r of [...w.rows, w.total, ...w.funds]) { assert.equal(r.pct, 0, r.key); assert.ok(WEIGHTED_METRICS.every((k) => r.m[k] === null), r.key); }
      if (z === -0.3) assert.equal(w.total.cr, 0);
    }
  });
  test('the reason is the review\'s own, for zero and for below zero', () => {
    assert.equal(noShareReason(totalled(0)), 'The total market value is 0.00, so each share of it is not applicable.');
    assert.equal(noShareReason(totalled(-1)), 'The total market value is below zero, so each share of it is not applicable.');
    assert.equal(noShareReason(totalled(0.01)), null);
    // a plan that sells everything and places nothing
    assert.equal(noShareReason({ assets: [], total: { cmv: { kind: 'missing', status: 'NOT AVAILABLE' } } } as unknown as AssetAllocation), 'No holding has a value, so there is nothing to weight.');
  });
  test('a line below zero and one that cancels: each keeps its amount and has no weighted figure; the others have theirs', () => {
    const hs = [hold({ id: 'x', cr: 4, ...key('A') }), hold({ id: 'y', cr: -1, ...key('B'), cat: 'Mid Cap Fund' }),
      ...[0.1, 0.2, -0.3].map((cr, i) => hold({ id: `s${i}`, cr, name: `Cancel ${i}`, product: 'PMS' }))];
    const w = weightedAnalytics({ holdings: hs, assets: assetsOf(hs), performance: null, scores: new Map([['A', 60], ['B', 30], ['C', 20]]) });
    const line = (l: string): AnalyticsRow => w.rows.find((r) => r.level === 'category' && r.label.toLowerCase() === l.toLowerCase())!;
    // a fund below zero is not in the fund book (engine/aggregate/amc.ts inMfBook): it stands on the line of its product
    near(line('Mutual Fund').cr, -1); near(line('Mutual Fund').pct, -100 / 3); assert.equal(line('Mutual Fund').m.score, null); assert.equal(line('Mutual Fund').funds, 0);
    assert.equal(line('PMS').cr, 0); assert.equal(line('PMS').pct, 0); assert.equal(line('PMS').m.score, null);
    near(line('Flexi Cap').m.score!.v, 60);
    near(w.total.cr, 3); near(w.total.m.score!.v, 60); near(w.total.m.score!.covered, 4 / 4.3); // by hand: the holdings above zero
  });
});

test('a category is written one way, as on the other slides, and stands in its place', () => {
  const hs = [hold({ id: 'f', name: 'A Fund', cr: 9 }), hold({ id: 's', name: 'B Fund', cr: 1, cat: 'Small cap Fund' }), hold({ id: 't', name: 'C Fund', cr: 1, cat: 'Small Cap Fund' }), hold({ id: 'm', name: 'D Fund', cr: 1, cat: 'Mid Cap Fund' })];
  const w = weightedAnalytics({ holdings: hs, assets: assetsOf(hs), performance: null });
  assert.deepEqual(w.rows.map((r) => r.label), ['Equity', 'Mid Cap', 'Small Cap', 'Flexi Cap']);
});

describe('the weighted analytics by hand', () => {
  const a = weightedAnalytics({ holdings: BOOK, assets: assetsOf(BOOK), performance: null, scores: SCORES });
  const row = (label: string): AnalyticsRow => a.rows.find((r) => r.label === label)!;
  test('shares, counts of schemes, and a score only over the value that has one', () => {
    near(a.total.cr, 20);
    assert.equal(a.total.funds, 4, 'two folios of one scheme are one fund; the strategy is none');
    assert.deepEqual(a.rows.map((r) => [r.level, r.funds]), [['asset', 3], ['category', 2], ['category', 1], ['category', 0], ['asset', 1]]);
    near(row('Equity').pct, 75);
    // (4 x 60 + 4 x 30) / 8; 8 of the equity's 15 and of the portfolio's 20 have a score
    near(row('Equity').m.score!.v, 45); near(row('Equity').m.score!.covered, 8 / 15);
    near(a.total.m.score!.v, 45); near(a.total.m.score!.covered, 0.4);
    const mid = a.rows.find((r) => r.level === 'category' && r.funds === 2)!;
    near(mid.m.score!.v, 30); near(mid.m.score!.covered, 4 / 6);
  });
  test('a figure no holding has is null and prints as a dash, never zero', () => {
    for (const k of WEIGHTED_METRICS) if (k !== 'score') assert.equal(a.total.m[k], null, k);
    assert.equal(row('Debt').m.score, null);
    const cells = c54CategoryLines({ a, indexOverlap: null, companies: null }, true, 'crore').at(-1)!.cells;
    assert.deepEqual(cells, ['Total portfolio', '4', '20.00', '100.00', '45.00*', ...Array<string>(10).fill('-')]);
  });
  test('without a pack there is no score and no score column', () => {
    const b = weightedAnalytics({ holdings: BOOK, assets: assetsOf(BOOK), performance: null });
    assert.equal(b.hasScore, false);
    assert.equal(c54CategoryLines({ a: b, indexOverlap: null, companies: null }, false, 'crore')[0]!.cells.length, 14);
    assert.deepEqual(c54Tiles({ a: b, indexOverlap: null, companies: null }, null).map((t) => [t.value, t.label, t.sub]), [['4', 'Mutual funds held', 'and 1 other holding']]);
  });
});

test('what the plan does with a scheme: every folio together', () => {
  const n = hold({ id: 'n', name: 'New Mid Fund', cr: 2, cat: 'Mid Cap Fund' });
  const outcome = {
    after: [BOOK[1]!, BOOK[2]!, BOOK[4]!, BOOK[5]!, n],
    changes: [{ holdingId: 'a1', before: 3e9, after: 0 }, { holdingId: 'b', before: 4e9, after: 7e9 }, { holdingId: 'c', before: 2e9, after: 0 }, { holdingId: 'n', before: 0, after: 2e9 }, { holdingId: 'p', before: 5e9, after: 5e9 }],
  } as unknown as AppliedOutcome;
  const m = planMoves(BOOK, outcome);
  assert.deepEqual([BOOK[0]!, BOOK[2]!, BOOK[3]!, n, BOOK[4]!].map((h) => m.get(schemeKey(h))), ['reduced', 'topup', 'exit', 'new', undefined]);
});

// ---- made-up sides for the sentences
const NONE = Object.fromEntries(WEIGHTED_METRICS.map((k) => [k, null])) as WeightedFigures;
type Some = Partial<Record<(typeof WEIGHTED_METRICS)[number], number>>;
type Fund = AnalyticsSide['a']['funds'][number];
const m = (o: Some): WeightedFigures => ({ ...NONE, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { v, covered: 0.8 }])) });
const cat = (label: string, funds: number, cr: number, pct: number, o: Some = {}): AnalyticsRow => ({ level: 'category', key: `c|${label}`, asset: 'Equity', label, funds, cr, pct, m: m(o) });
const asset = (label: 'Equity' | 'Debt', funds: number, cr: number, pct: number): AnalyticsRow => ({ ...cat(label, funds, cr, pct), level: 'asset', key: `a|${label}`, asset: label });
const total = (funds: number, o: Some): AnalyticsRow => ({ ...cat('Total portfolio', funds, 10, 100, o), level: 'total', key: 'total', asset: null });
const fund = (name: string, category: string, pct: number, o: Some = {}, move: Fund['move'] = null, x: Partial<Fund> = {}): Fund =>
  ({ key: name.toLowerCase(), name, fund: true, passive: false, asset: 'Equity', category, cr: pct / 10, pct, m: m(o), move, ...x });
const side = (rows: AnalyticsRow[], t: AnalyticsRow, funds: Fund[], x: Partial<AnalyticsSide> = {}): AnalyticsSide =>
  ({ a: { rows, total: t, funds, hasScore: false, returnDates: [], riskDate: '', directRatios: false }, indexOverlap: 41.5, companies: 200, ...x });
const NOW = side(
  [asset('Equity', 5, 8, 80), cat('Mid Cap', 3, 5, 50, { alpha: -1.37 }), cat('Flexi Cap', 2, 3, 30, { alpha: 2.61 }), asset('Debt', 1, 2, 20)],
  total(6, { r3y: 14.2, sharpe: 0.98, alpha: 0.68, sd: 13.4 }),
  [fund('Beta Mid', 'Mid Cap', 25, { sharpe: 0.71, alpha: -2.1 }, 'exit'), fund('Gamma Mid', 'Mid Cap', 20, { sharpe: 0.9, alpha: 0.4 }, 'topup'), fund('Tiny Mid', 'Mid Cap', 0.6, {}, 'exit'),
    fund('Alpha Flexi', 'Flexi Cap', 30, { sharpe: 1.29, alpha: 2.61 }), fund('Strategy One', 'PMS', 2, {}, null, { fund: false }), fund('Strategy Two', 'PMS', 3, {}, null, { fund: false })]);
const THEN = side(
  [asset('Equity', 3, 8, 80), cat('Mid Cap', 1, 5, 50, { alpha: 0.4 }), cat('Flexi Cap', 2, 3, 30, { alpha: 2.61 }), asset('Debt', 1, 2, 20)],
  total(4, { r3y: 15.6, sharpe: 1.24, alpha: 1.55, sd: 13.9 }), [fund('Gamma Mid', 'Mid Cap', 50, { sharpe: 0.9, alpha: 0.4 }, 'topup'), fund('New Flexi', 'Flexi Cap', 5, {}, 'new')], { companies: 190 });
const T = (o: Partial<ScenarioTotals> = {}): ScenarioTotals => ({ portfolio: 10e9, portfolioAfter: 10e9, released: 3e9, deployed: 3e9, unallocated: 0, keptAsCash: 0, freshMoney: 0, rowsMovingMoney: 2, ...o } as ScenarioTotals);
const said = (ps: ReadonlyArray<{ lead: string; text: string }>): string[] => ps.map((p) => `${p.lead} ${p.text}`);

describe('the sentences', () => {
  test('the current portfolio: where the drag sits, where it works, what the funds average', () => {
    assert.deepEqual(said(currentParagraphs(NOW, 'crore')), [
      'The drag sits in Mid Cap. It holds 50.00% of the portfolio with a weighted three-year alpha of -1.37%, known for 80.00% of its value: over the three years the active fee paid there was not earned back in performance.',
      'Flexi Cap does the work. It holds 30.00% of the portfolio with a weighted three-year alpha of 2.61%, known for 80.00% of its value: over the three years this category added return beyond the market risk taken.',
      'The weighted three-year return of the funds is 14.20% a year. It is the average of the funds held today by market value, over the 80.00% of the portfolio with a three-year record, not the return of the portfolio itself.',
    ]);
  });
  test('an index category is not judged by its alpha, and a portfolio without figures says nothing', () => {
    const x = side([asset('Equity', 1, 1, 100), cat('Large Cap', 1, 1, 100, { alpha: -0.3 })], total(1, {}), [fund('Zeta Index', 'Large Cap', 100, { alpha: -0.3 }, null, { passive: true })]);
    assert.ok(!currentParagraphs(x, 'crore').some((p) => p.id === 'drag'));
    assert.deepEqual(currentParagraphs(side([], total(0, {}), []), 'crore'), []);
  });
  test('the class that leads the portfolio; what is not classified is no class, so it leads nothing (CR-0068)', () => {
    const none = (cr: number): AnalyticsRow => ({ ...asset('Equity', 0, cr, cr * 10), key: 'a|Unknown', asset: 'Unknown', label: 'Not classified' });
    const mix = (...rows: AnalyticsRow[]): string => said(currentParagraphs(side(rows, total(1, {}), [fund('Core One', 'Flexi Cap', 18)]), 'crore').filter((p) => p.id === 'mix'))[0]!;
    assert.equal(mix(asset('Equity', 1, 5.5, 55), asset('Debt', 1, 1.5, 15), none(3)), 'Equity leads the portfolio with 55.00% of the value. The largest single holding is Core One, at 18.00%.');
    assert.equal(mix(asset('Equity', 1, 2.5, 25), asset('Debt', 1, 1.5, 15), none(6)), 'The largest part of the value, 60.00%, is not classified. Equity is the largest class, with 25.00%. The largest single holding is Core One, at 18.00%.');
    assert.equal(mix(none(10)), 'The largest part of the value, 100.00%, is not classified. The largest single holding is Core One, at 18.00%.');
  });
  test('after the plan: the breadth, the record, and the trade-off said plainly', () => {
    const p = changeParagraphs(NOW, THEN, 'crore', null);
    assert.deepEqual(p.map((x) => x.lead), ['Fewer funds, nearly the same breadth.', 'The weighted figures are higher after the plan.', 'The weighted averages of the equity funds\' risk measures are higher.']);
    assert.match(p[0]!.text, /from 6 to 4, and the companies held through them go from 200 to 190\.$/);
    assert.match(p[1]!.text, /three-year return goes from 14\.20% to 15\.60%.*move with the mix as well as with the funds, and are not a forecast\.$/);
    assert.match(p[2]!.text, /standard deviation goes from 13\.40% to 13\.90%\.$/);
    assert.equal(changeParagraphs(THEN, NOW, 'crore', null)[1]!.lead, 'The weighted figures are lower after the plan.');
    // a figure that stays the same is not called lower
    const s = (sharpe: number): AnalyticsSide => side([], total(4, { r3y: 12 - sharpe, sharpe: 0.6 }), []);
    assert.equal(changeParagraphs(s(0.1), s(0.2), 'crore', null).find((x) => /stays at/.test(x.text))!.lead, 'The weighted three-year return is lower after the plan.');
    assert.equal(changeParagraphs(NOW, side(THEN.a.rows, total(4, { r3y: 15.6, sharpe: 0.7 }), []), 'crore', null)[1]!.lead, 'The weighted three-year return and Sharpe ratio move both ways.');
  });
  test('rebalance and why: the kind of change, the duplication, the weak category, what stays', () => {
    const p = whyParagraphs({ equityKnown: true, now: NOW, then: THEN, totals: T(), averageOverlap: { now: 38.2, then: 31.4 }, unit: 'crore' });
    assert.deepEqual(said(p), [
      'This is a consolidation, not a change of allocation. 30.00% of the value is sold, and no asset class and no equity category moves by as much as 1% of the portfolio: the mutual funds go from 6 to 4.',
      'The overlap between the funds comes down. Mid Cap goes from 3 funds to 1, and the average overlap of two equity funds compared goes from 38.20% to 31.40%.',
      'The weighted alpha of Mid Cap is higher after the plan. Its weighted three-year alpha is -1.37% now, known for 80.00% of its value; the plan keeps its share at 50.00%, and its weighted alpha is 0.40% after it.',
      'Most of the portfolio stays where it is. 70.00% of the value is not sold. The tax and the exit load of each sale are not assessed here and are to be confirmed before an order is placed.',
    ]);
    // CR-0063 (D459): where the deck gives an estimate of the plan's tax, the last sentence says where, never "not assessed"
    const base = { equityKnown: true, now: NOW, then: THEN, totals: T(), averageOverlap: null, unit: 'crore' as const };
    const last = (tax: WhyTax | null): string => whyParagraphs({ ...base, tax }).at(-1)!.text;
    assert.equal(last(null), '70.00% of the value is not sold. The tax and the exit load of each sale are not assessed here and are to be confirmed before an order is placed.');
    assert.equal(last({ where: 'slide', part: false }), '70.00% of the value is not sold. The tax on the sales is estimated on the slide Cost and Tax Impact; the exit load is not assessed and is to be confirmed before an order is placed.');
    assert.equal(last({ where: 'slide', part: true }), '70.00% of the value is not sold. The tax is estimated for the sales that could be assessed, on the slide Cost and Tax Impact; the exit load is not assessed and is to be confirmed before an order is placed.');
    assert.equal(last({ where: 'actions', part: false }), '70.00% of the value is not sold. The tax on the sales is estimated under Portfolio Actions; the exit load is not assessed and is to be confirmed before an order is placed.');
    assert.equal(last({ where: 'stages', part: false }), '70.00% of the value is not sold. The tax on the sales is estimated on the slide with the date of each sale; the exit load is not assessed and is to be confirmed before an order is placed.');
    assert.deepEqual(WHY_TAX_WHERE, { slide: `on the slide ${PLAN_TAX.title}`, actions: `under ${C27_TITLE}`, stages: 'on the slide with the date of each sale' }, 'the slides\' own titles; the third by what it shows, for its title has a word the commentary refuses');
    // a plan that makes the weak category no better does not claim it, and a change of allocation is called one
    const worse = side([asset('Equity', 5, 7, 70), cat('Mid Cap', 3, 5, 50, { alpha: -1.4 }), asset('Debt', 1, 3, 30)], total(6, {}), []);
    const q = whyParagraphs({ equityKnown: true, now: NOW, then: worse, totals: T(), averageOverlap: null, unit: 'crore' });
    assert.ok(!q.some((x) => x.id === 'weak'));
    assert.equal(q[0]!.lead, 'The plan changes the allocation.');
    assert.match(q[0]!.text, /Equity goes from|equity from/);
    // D436: a line whose shares are not known: the other classes only
    const u = whyParagraphs({ equityKnown: false, now: NOW, then: worse, totals: T(), averageOverlap: null, unit: 'crore' })[0]!;
    assert.equal(u.lead, 'The plan changes the allocation.');
    assert.doesNotMatch(u.text, /[Ee]quity/);
  });
});

// CR-0052, the financial review: a weighted average of the funds' figures is not the portfolio's own figure, and a sentence says only what the
// figures show. One made-up case for each of its ten points.
describe('the financial review of the sentences', () => {
  const at = (o: Partial<Record<(typeof WEIGHTED_METRICS)[number], [number, number]>>): WeightedFigures => ({ ...NONE, ...Object.fromEntries(Object.entries(o).map(([k, [v, covered]]) => [k, { v, covered }])) });
  const tot = (funds: number, o: Parameters<typeof at>[0]): AnalyticsRow => ({ ...total(funds, {}), m: at(o) });
  const text = (ps: ReadonlyArray<{ id: string; lead: string; text: string }>, id: string): string => ps.filter((p) => p.id === id).map((p) => `${p.lead} ${p.text}`).join('');
  const why = (now: AnalyticsSide, then: AnalyticsSide, overlap: { now: number; then: number } | null = null) => whyParagraphs({ equityKnown: true, now, then, totals: T(), averageOverlap: overlap, unit: 'crore' });

  test('the limits are the record\'s', () => assert.deepEqual([COVERAGE_GAP, MATERIAL_SHIFT, MATERIAL_CUT, SHARPE_GAP, ALPHA_LEAST, JUDGED_LEAST, STRONGER_SHARPE], [10, 1, 0.25, 0.25, 0.5, 0.5, 0.1]));

  test('1. the same funds in another mix are no better record', () => {
    // 60 and 40 of a fund at 13.5% and a fund at 6.5%, then 85 and 15: 10.70% and 12.45%, though neither fund changed
    const mix = (e: number): AnalyticsSide => side([asset('Equity', 1, e / 10, e), asset('Debt', 1, 10 - e / 10, 100 - e)], tot(2, { r3y: [(e * 13.5 + (100 - e) * 6.5) / 100, 1] }), []);
    const p = text(changeParagraphs(mix(60), mix(85), 'crore', null), 'record');
    assert.match(p, /^The weighted figures are higher after the plan\. The weighted three-year return goes from 10\.70% to 12\.45%\..*moves with the mix/);
    assert.doesNotMatch(p, /better|weaker|improve/);
  });
  test('2. two sides that cover different parts of the value are not compared, and both coverages are printed', () => {
    // 50 at -1.6 and 50 at +0.8 give -0.40 over all of it; the first swapped for a fund without ratios gives +0.80 over half
    const [a, b] = [side([], tot(2, { alpha: [-0.4, 1] }), []), side([], tot(2, { alpha: [0.8, 0.5] }), [])];
    const p = text(changeParagraphs(a, b, 'crore', null), 'record');
    assert.equal(p, 'The weighted figures before and after the plan cannot be compared. The weighted alpha is not compared: it covers 100.00% of the value now and 50.00% after the plan.');
    assert.equal(c54Tiles(b, a).find((t) => /alpha/.test(t.label))!.sub, 'over 50.00% (was -0.40% over 100.00%)');
    // a gap of ten is still compared, one above it is not
    const near10 = (c: number): string => text(changeParagraphs(side([], tot(2, { alpha: [0.5, 1] }), []), side([], tot(2, { alpha: [0.8, c] }), []), 'crore', null), 'record');
    assert.match(near10(0.9), /^The weighted figures are higher/); assert.match(near10(0.899), /not compared/);
  });
  test('3. a figure that rests on a part of its line is marked, and the sheet has the coverage of every line', () => {
    const x = side([{ ...cat('Mid Cap', 2, 5, 50), m: at({ alpha: [1.5, 0.6], beta: [0.9, 1] }) }], tot(2, { alpha: [1.5, 0.3], beta: [0.9, 1] }), []);
    const c = c54CategoryLines(x, false, 'crore')[0]!.cells;
    assert.deepEqual([c[7], c[9]], ['0.90', '1.50*']);
    assert.match(c54Footnote(x, null, null).join(' '), /\* A marked figure rests on a part of its line's value only\./);
    const rows = rebalancingAnalyticsRows({ x: { before: x, after: x, composition: [], houses: { before: null, after: null } }, unit: 'crore', asOnText: null }).map((r) => r.map((v) => (v === null || typeof v !== 'object' ? v : (v as { v: unknown }).v)));
    const k = rebalancingAnalyticsHeads('crore').indexOf('Alpha %');
    assert.deepEqual(rows.filter((r) => r[0] === 'Coverage, % of value').map((r) => [r[1], r[2], r[k]]), [['Before', 'Equity: Mid Cap', 60], ['Before', 'Total portfolio', 30], ['After', 'Equity: Mid Cap', 60], ['After', 'Total portfolio', 30]]);
  });
  test('4. lower averages are averages, and more moves with the equity market only where equity rises with hybrids looked through', () => {
    const s = (e: number, sd: number, h = 0): AnalyticsSide => side([asset('Equity', 2, e / 10, e), ...(h > 0 ? [asset('Hybrid', 1, h / 10, h)] : []), asset('Debt', 1, 10 - (e + h) / 10, 100 - e - h)], tot(3, { sd: [sd, 0.6] }), []);
    const says = (a: AnalyticsSide, b: AnalyticsSide, l: EquityNet | null): string => text(changeParagraphs(a, b, 'crore', l), 'risk');
    const at2 = (now: number, then: number, hedged = false, cr = then / 10): EquityNet => ({ now: { pct: now, cr: now / 10, hedged: false, hybrid: true }, then: { pct: then, cr, hedged, hybrid: true } });
    const LOW = 'The weighted averages of the equity funds\' risk measures are lower. The weighted standard deviation goes from 14.50% to 13.75%.';
    assert.equal(says(s(60, 14.5), s(60, 13.75), at2(60, 60)), LOW);
    assert.equal(says(s(60, 14.5), s(68, 13.75), at2(60, 68)), 'The plan raises the share of equity. Equity goes from 60.00% to 68.00% of the portfolio, so more of the value moves with the equity market. The weighted standard deviation goes from 14.50% to 13.75%.');
    // CR-0058 (D424): a hybrid fund that holds shares is sold: equity rises by asset class only
    assert.equal(says(s(60, 14.5, 10), s(68, 13.75), at2(68, 68)), `${LOW} By asset class equity goes from 60.00% to 68.00%, as hybrid falls from 10.00% to 0.00%; with the shares inside hybrid funds counted it stays at 68.00%.`);
    assert.match(says(s(60, 14.5, 10), s(61, 13.75), at2(67, 61)), /with the shares inside hybrid funds counted it goes from 67\.00% to 61\.00%\.$/);
    assert.match(says(s(60, 14.5, 10), s(68, 13.75, 2), at2(65, 69)), /^The plan raises the share of equity\. With the shares inside hybrid funds counted, equity goes from 65\.00% to 69\.00% of the portfolio, so more of the value moves/);
    assert.match(says(s(60, 14.5), s(68, 13.75), at2(58, 66, true)), /^The plan raises the share of equity\. With the shares inside hybrid funds counted, net of hedges, equity goes from 58\.00% to 66\.00%/);
    // D425: a hybrid fund exchanged for one that hedges; money taken out, so that the share rises and the equity does not
    assert.equal(says(s(40, 14.5, 60), s(40, 13.75, 60), at2(82, 81, true)), `${LOW} With the shares inside hybrid funds counted, net of hedges, equity goes from 82.00% to 81.00% of the portfolio.`);
    // (6 Cr of equity is 68% of the 8.82 Cr that stays invested)
    const less = s(68, 13.75); less.a.total = { ...less.a.total, cr: 6 / 0.68 };
    assert.match(says(s(60, 14.5), less, at2(60, 68, false, 6)), /^The plan raises the share of equity\. Equity goes from 60\.00% to 68\.00% of what stays invested\. The weighted/);
    // D437: no hybrid fund held: the asset class, and no word of hybrid funds
    const none = at2(60, 68); assert.doesNotMatch(says(s(60, 14.5), s(68, 13.75), { now: { ...none.now, pct: 63, hybrid: false }, then: { ...none.then, pct: 71, hybrid: false } }), /hybrid|63|71/);
    // not known: no conclusion
    assert.equal(says(s(60, 14.5, 10), s(68, 13.75), null), LOW);
    assert.equal(says(side([asset('Equity', 1, 6, 60)], tot(1, {}), []), side([asset('Equity', 1, 7, 70)], tot(1, {}), []), at2(75, 75)), 'The plan does not raise the exposure to the equity market. By asset class equity goes from 60.00% to 70.00%; with the shares inside hybrid funds counted it stays at 75.00%.');
  });
  test('5 and 10. the benchmarks and the rolling return are defined on the slide, and the two returns have two names', () => {
    const x: AnalyticsSide = side([], tot(2, { r3y: [11, 1], roll3y: [12, 1], beta: [0.9, 1] }), []); x.a.riskDate = '30 Nov 2026';
    assert.match(c54Footnote(x, null, null).join(' '), /measured against the index of each fund's category, so an average mixes benchmarks\./);
    // the definitions in full are the sheet's
    const n = rebalancingAnalyticsRows({ x: { before: x, after: x, composition: [], houses: { before: null, after: null } }, unit: 'crore', asOnText: null }).flat().map((v) => (v === null || typeof v !== 'object' ? '' : String((v as { v: unknown }).v))).join(' ');
    assert.match(n, /measured against the index of the fund's category \(Nifty 100, Midcap 150 or Smallcap 250; Nifty 500 for the others\), so an average mixes benchmarks\./);
    assert.match(n, /3Y rolling return: the average of the three-year returns a year over the daily windows ending in the two years to the date of the ratios\./);
    assert.notEqual(RETURN_LABEL.r3y, RETURN_LABEL.roll3y);
    const h = rebalancingAnalyticsHeads('crore');
    assert.ok(h.includes('3Y return (weighted) %') && h.includes('3Y rolling return (weighted) %'));
    assert.doesNotMatch(c54Footnote(side([], total(2, {}), []), null, null).join(' '), /Weighted|benchmarks/, 'nothing to explain without a figure');
  });
  test('D1. the money a plan puts in no fund is said under the figures after it, whatever else the footnote has to say', () => {
    const money = '\u20B91.25 Cr not placed in a fund is outside the figures after the plan.';
    const all = { r1y: 1, r3y: 2, r5y: 3, beta: 1, sd: 9, alpha: 1, sharpe: 1, dc: 90 };
    for (const planSwitched of [false, true]) for (const directUnscored of [false, true]) for (const directRatios of [false, true]) for (const hasScore of [false, true]) {
      const x = side([], total(4, all), []), full = { ...x, a: { ...x.a, planSwitched, directUnscored, directRatios, hasScore, returnDates: [20437, 20438], riskDate: '30 Nov 2025' } };
      const { text, dropped } = deckFootnote(c54Footnote(full, NOW, '31 Dec 2025', [money]), cambria);
      assert.ok(text.includes(money), dropped.join(' | '));
      assert.match(text, /Past record[^.]*, not a forecast\./);
    }
  });
  test('M1. a category is judged on at least half of its value and on an alpha to speak of, and the line says how much of it is known', () => {
    const x = (alpha: number, covered: number): AnalyticsSide => side([asset('Equity', 2, 8, 80), { ...cat('Focused', 2, 5, 50), m: at({ alpha: [alpha, covered] }) }], total(2, {}), [fund('Focus One', 'Focused', 50, { alpha })]);
    const ids = (alpha: number, covered: number): string[] => currentParagraphs(x(alpha, covered), 'crore').map((p) => p.id);
    assert.ok(!ids(-0.01, 0.1).includes('drag') && !ids(-3, 0.49).includes('drag') && !ids(-0.49, 1).includes('drag'));
    assert.ok(ids(-0.5, 0.5).includes('drag') && ids(0.5, 0.5).includes('works') && !ids(0.49, 1).includes('works'));
    assert.match(text(currentParagraphs(x(-1.25, 0.65), 'crore'), 'drag'), /of -1\.25%, known for 65\.00% of its value: over the three years the active fee paid there was not earned back/);
    assert.equal(text(why(x(-0.4, 1), side([asset('Equity', 1, 8, 80)], total(1, {}), [])), 'weak'), '', 'a category a little under its index is no weak record');
  });
  test('6. funds are compared inside one category only', () => {
    const cats = [asset('Equity', 3, 9, 90), cat('Large Cap', 2, 6, 60, { alpha: 0.2 }), cat('Small Cap', 1, 3, 30, { alpha: 0.3 })];
    const funds = (b: number): Fund[] => [fund('Core One', 'Large Cap', 30, { sharpe: 0.62, alpha: 0.2 }), fund('Core Two', 'Large Cap', 30, { sharpe: b, alpha: 0.2 }), fund('Small One', 'Small Cap', 30, { sharpe: 1.38, alpha: 0.3 })];
    const p = (b: number): string => text(currentParagraphs(side(cats, total(3, {}), funds(b)), 'crore'), 'spread');
    assert.equal(p(0.6), '', 'the distance to another segment is not a difference of quality');
    assert.equal(p(0.9), 'The Large Cap funds have different records. Inside this one category the three-year Sharpe ratios run from 0.62 for Core One to 0.90 for Core Two, so the choice of fund has made the difference.');
  });
  test('7. a consolidation needs fewer funds and no material move between categories', () => {
    const s = (large: number, small: number, funds: number): AnalyticsSide => side([asset('Equity', funds, 8, 80), ...(large ? [cat('Large Cap', 2, large / 10, large)] : []), ...(small ? [cat('Small Cap', 2, small / 10, small)] : [])], total(funds, {}), []);
    assert.match(text(why(s(45, 0, 4), s(0, 45, 3)), 'kind'), /^The plan moves money between categories, not between asset classes\. Large Cap goes from 45\.00% to 0\.00% and Small Cap from 0\.00% to 45\.00% of the portfolio\./);
    assert.match(text(why(s(45, 5, 4), s(45, 5, 6)), 'kind'), /^The plan keeps the allocation as it is\./);
    assert.match(text(why(s(45, 5, 4), s(45.5, 4.5, 3)), 'kind'), /^This is a consolidation, not a change of allocation\./);
  });
  test('7b. every category is tested, debt too; one that cannot be is not claimed', () => {
    const s = (liquid: number, credit: number, funds: number, name = 'Credit Risk'): AnalyticsSide => side([asset('Equity', funds - 1, 6, 60), cat('Flexi Cap', funds - 1, 6, 60), asset('Debt', 1, 4, 40)], total(funds, {}),
      [fund('Core', 'Flexi Cap', 60), ...(liquid ? [fund('Cash Like', 'Liquid', liquid, {}, null, { asset: 'Debt' })] : []), ...(credit ? [fund('Yield', name, credit, {}, null, { asset: 'Debt' })] : [])]);
    assert.match(text(why(s(40, 0, 4), s(0, 40, 4)), 'kind'), /^The plan moves money between categories, not between asset classes\. Credit Risk goes from 0\.00% to 40\.00% and Liquid from 40\.00% to 0\.00% of the portfolio\./);
    assert.match(text(why(s(40, 0, 4), s(40, 0, 3)), 'kind'), /no asset class and no category moves/);
    assert.match(text(why(s(20, 20, 4, 'Category not given'), s(20, 20, 3, 'Category not given')), 'kind'), /no asset class and no equity category moves/);
  });
  test('2b. a figure that is left out of a comparison is named, with the reason', () => {
    const s = (r: number, c: number, sharpe: number): AnalyticsSide => side([], tot(2, { r3y: [r, 1], alpha: [0.5, c], sharpe: [sharpe, c], sd: [14, c] }), []);
    const p = changeParagraphs(s(10.5, 0.7, 0.6), s(11.25, 0.5, 0.7), 'crore', null);
    assert.equal(text(p, 'record'), 'The weighted three-year return is higher after the plan. The weighted three-year return goes from 10.50% to 11.25%. The weighted Sharpe ratio and alpha are not compared: they cover 70.00% of the value now and 50.00% after the plan. This average of past records moves with the mix as well as with the funds, and is not a forecast.');
    assert.equal(text(p, 'risk'), 'The risk measures before and after the plan cannot be compared. The weighted standard deviation is not compared: it covers 70.00% of the value now and 50.00% after the plan.');
    const lost = side([], tot(2, { r3y: [10.5, 1] }), []);
    assert.match(text(changeParagraphs(s(10.5, 0.7, 0.6), lost, 'crore', null), 'record'), /^The weighted three-year return does not change\..*they cover 70\.00% of the value now and 0\.00% after the plan\./);
  });
  test('2c. CR-0077: a scheme moved to its own Direct plan is the same fund, said after the weighted return it explains; a plan of switches only moves no mix', () => {
    const s = (r: number, c: number, sharpe: number): AnalyticsSide => side([], tot(2, { r3y: [r, 1], alpha: [0.5, c], sharpe: [sharpe, c], sd: [14, c] }), []);
    const p = (marks: { toDirect: boolean; only: boolean } | null): string => text(changeParagraphs(s(23.11, 0.8, 0.6), s(23.47, 0.4, 0.7), 'crore', null, marks), 'record');
    const from = 'The weighted three-year return is higher after the plan. The weighted three-year return goes from 23.11% to 23.47%.', not = ' The weighted Sharpe ratio and alpha are not compared: they cover 80.00% of the value now and 40.00% after the plan.';
    const mix = ' This average of past records moves with the mix as well as with the funds, and is not a forecast.', still = ' This average of past records is not a forecast.';
    assert.equal(SAME_FUND, 'A scheme moved to its own Direct plan is the same fund: its return differs only by the plan\'s cost.');
    assert.equal(p({ toDirect: true, only: true }), from + ' ' + SAME_FUND + not + still);
    assert.equal(p({ toDirect: true, only: false }), from + ' ' + SAME_FUND + not + mix);
    assert.equal(p({ toDirect: false, only: true }), from + not + still, 'a switch to the Regular plan and nothing else');
    assert.equal(p({ toDirect: false, only: false }), from + not + mix);
    assert.equal(p(null), from + not + mix, 'without the marks: as before');
    // several figures compared: "These averages ... are"
    const all = (r: number): AnalyticsSide => side([], tot(2, { r3y: [r, 1], alpha: [0.5, 1], sharpe: [0.6, 1] }), []);
    assert.match(text(changeParagraphs(all(23.11), all(23.47), 'crore', null, { toDirect: true, only: true }), 'record'), /goes from 23\.11% to 23\.47%, .*\. A scheme moved to its own Direct plan is the same fund: its return differs only by the plan's cost\. These averages of past records are not a forecast\.$/);
    // the return itself is not compared: nothing to explain, so nothing is said, and the foot keeps its own sentence on a switch
    const uneven = text(changeParagraphs(side([], tot(2, { r3y: [23.11, 1], alpha: [0.5, 1], sharpe: [0.6, 1] }), []), side([], tot(2, { r3y: [23.47, 0.4], alpha: [0.5, 1], sharpe: [0.7, 1] }), []), 'crore', null, { toDirect: true, only: true }), 'record');
    assert.ok(uneven !== '' && !uneven.includes(SAME_FUND) && /three-year return is not compared/.test(uneven), uneven);
    const foot = (said: boolean): string => { const x = side([], total(4, { r3y: 2 }), []); return c54Footnote({ ...x, a: { ...x.a, planSwitched: true } }, NOW, null, [], said).join(' '); };
    assert.ok(foot(false).includes('A switch between two plans of one scheme is no change of fund.'));
    assert.ok(!foot(true).includes('A switch between two plans'), 'the paragraph says it: the foot does not say it a second time');
    // the workbook's sheet: one note more, and none without the mark
    const x = side([], total(2, { r3y: 2 }), []), notes = (sameFund?: boolean): string[] => rebalancingAnalyticsRows({ x: { before: x, after: x, composition: [], houses: { before: null, after: null, why: null }, ...(sameFund ? { sameFund } : {}) }, unit: 'crore', asOnText: null })
      .filter((r) => (r[0] as { v?: unknown } | null)?.v === 'Note').map((r) => String((r[1] as { v: unknown }).v));
    assert.deepEqual(notes(true).filter((n) => !notes().includes(n)), [SAME_FUND]);
    assert.equal(notes(true).indexOf(SAME_FUND), notes(true).findIndex((n) => /^A weighted average of ratios is an approximation/.test(n)) + 1, 'after the note on the weighted averages');
  });
  test('8. a weak category is reduced or left, never "addressed"; its figure is quoted only when it is known and better', () => {
    const s = (pct: number, m2: WeightedFigures): AnalyticsSide => side([asset('Equity', 2, 8, 80), { ...cat('Focused', 2, pct / 10, pct), m: m2 }], total(3, {}), [fund('Focus One', 'Focused', pct, { alpha: -1.5 })]);
    const now = s(20, at({ alpha: [-1.5, 1] }));
    const p = (pct: number, m2: WeightedFigures): string => text(why(now, s(pct, m2)), 'weak');
    assert.equal(p(19.99, at({ alpha: [-1.9, 1] })), '', 'a hundredth less, and a worse alpha');
    assert.equal(p(19.99, NONE), '', 'a hundredth less, and an alpha that is not known');
    assert.equal(p(20, at({ alpha: [0.6, 0.5] })), '', 'better only over another part of the value');
    assert.equal(p(12, at({ alpha: [-1.9, 1] })), 'The plan reduces Focused, a category with a weak record. Its weighted three-year alpha is -1.50% now, known for all of its value; the plan takes its share from 20.00% to 12.00%, and its weighted alpha is -1.90% after it.');
    assert.match(p(12, NONE), /, and its weighted alpha after it is not known\.$/);
    assert.match(p(12, at({ alpha: [0.6, 0.5] })), /covers another part of the value, so the two are not compared\.$/);
    assert.match(p(20, at({ alpha: [-0.7, 1] })), /^The weighted alpha of Focused is higher after the plan\..* and its weighted alpha is -0\.70% after it\.$/);
    assert.match(text(why(now, side([asset('Equity', 1, 8, 80)], total(1, {}), [])), 'weak'), /^The plan leaves Focused, a category with a weak record\./);
  });
  test('9. fewer funds are no proof of duplication: the overlap is quoted on both sides, also when it rises', () => {
    assert.equal(text(why(NOW, THEN, { now: 31.5, then: 36.25 }), 'duplication'), 'Fewer funds in Mid Cap, but the overlap between the funds rises. Mid Cap goes from 3 funds to 1, and the average overlap of two equity funds compared goes from 31.50% to 36.25%.');
    assert.equal(text(why(NOW, THEN), 'duplication'), 'Fewer funds in Mid Cap. Mid Cap goes from 3 funds to 1.');
    assert.equal(text(why(NOW, NOW, { now: 31.5, then: 36.25 }), 'duplication'), 'The overlap between the funds rises. The average overlap of two equity funds compared goes from 31.50% to 36.25%.');
  });
});

describe('the worked example of the record (CR-0052), by hand', () => {
  // four funds of equity, one of debt, one strategy. Alpha: (30 x 2 + 20 x -1 + 10 x 0.5) / 60; the fund of 15 has no ratio
  const F = (cr: number, o: Some, fd = true) => ({ cr, o, fd });
  const now = [F(30, { r3y: 12, alpha: 2, sd: 14 }), F(20, { r3y: 9, alpha: -1, sd: 13 }), F(10, { r3y: 10, alpha: 0.5, sd: 15 }), F(15, { r3y: 11 }), F(15, { r3y: 7 }), F(10, {}, false)];
  // the fund of 20 is sold: 12 to the fund of 30, 8 to the fund of 10
  const then = [F(42, { r3y: 12, alpha: 2, sd: 14 }), F(18, { r3y: 10, alpha: 0.5, sd: 15 }), F(15, { r3y: 11 }), F(15, { r3y: 7 }), F(10, {}, false)];
  const score = (rows: typeof now, k: 'r3y' | 'alpha' | 'sd') => {
    // the function of the slides, with the figure in the place of a score: the averaging is one rule for every metric
    const hs = rows.map((r, i) => hold({ id: `w${i}`, name: `Worked ${'ABCDEF'[i]} Fund`, cr: r.cr, ...(r.fd ? { key: `w${i}` } : { product: 'PMS' }) }));
    const x = weightedAnalytics({ holdings: hs, assets: assetsOf(hs), performance: null, scores: new Map(rows.flatMap((r, i) => (r.o[k] === undefined ? [] : [[`w${i}`, r.o[k]!] as const]))) }).total.m.score!;
    return [Math.round(x.v * 1e4) / 1e4, Math.round(x.covered * 1e4) / 1e4];
  };
  test('before and after', () => {
    assert.deepEqual([score(now, 'r3y'), score(then, 'r3y')], [[10.1111, 0.9], [10.6, 0.9]]);
    assert.deepEqual([score(now, 'alpha'), score(then, 'alpha')], [[0.75, 0.6], [1.55, 0.6]]);
    assert.deepEqual([score(now, 'sd'), score(then, 'sd')], [[13.8333, 0.6], [14.3, 0.6]]);
  });
});

describe('the tables of the slides', () => {
  test('the fund table: every fund, the other holdings by product, the tints of the plan and their legend', () => {
    const pre = c54FundLines(NOW, false, 'pre');
    assert.deepEqual(pre.map((l) => [l.name, l.kind]), [['Beta Mid', 'exit'], ['Gamma Mid', 'body'], ['Tiny Mid', 'exit'], ['Alpha Flexi', 'body'], ['PMS (2 holdings)', 'body'], ['Total', 'grandTotal']]);
    assert.equal(pre.at(-2)!.cells[1], '5.00');
    assert.equal(c54FundHeading(pre, 'pre'), 'FUND ALLOCATION (red: proposed exit)');
    assert.ok(c54FundLines(NOW, false, 'now').every((l) => l.kind !== 'exit'), 'no tint without a plan');
    const post = c54FundLines(THEN, false, 'post');
    assert.equal(c54FundHeading(post, 'post'), 'FUND ALLOCATION (green: new addition; tan: top-up)');
  });
  test('the tiles after the plan carry the figure before it', () => {
    assert.deepEqual(c54Tiles(THEN, NOW).map((t) => [t.value, t.sub]), [['4', 'Before: 6'], ['15.60%', 'Before: 14.20%; both over 80.00%'], ['1.24', 'Before: 0.98; both over 80.00%'], ['1.55%', 'Before: 0.68%; both over 80.00%'], ['41.50%', 'Before: 41.50%']]);
  });
  test('the composition: a line of either side, the change as the two sides print it', () => {
    const rows = compositionRows(NOW, side([asset('Equity', 6, 7.5, 75), cat('Mid Cap', 1, 5, 50), cat('Small Cap', 1, 2.5, 25), asset('Debt', 1, 2.5, 25)], total(6, {}), []));
    assert.deepEqual(rows.map((r) => r.label), ['Equity', 'Mid Cap', 'Small Cap', 'Flexi Cap', 'Debt', 'Total portfolio']);
    const cells = c55Lines(rows, 'crore').map((l) => l.cells);
    assert.deepEqual(cells[0], ['Equity', '5', '8.00', '80.00', '6', '7.50', '75.00', '-0.50', '-5.00%']);
    assert.deepEqual(cells[2], ['Small Cap', '-', '-', '-', '1', '2.50', '25.00', '+2.50', '+25.00%']);
    assert.equal(cells[5]![7], '0.00');
  });
  test('a table of narrow columns: its own side margins narrow every column', () => {
    const spec = { box: { x: 0, y: 0, w: 300, h: 100 }, header: ['Name', 'V'], rows: [{ t: 'One' }], cells: (r: { t: string }) => ({ texts: [r.t, '1.00'] }), wrap: [0], kinds: { isTotal: () => false, isGroupHeader: () => false }, measure: cambria };
    assert.deepEqual([fitTable(spec).margin[1], fitTable({ ...spec, side: 2 }).margin[1], fitTable({ ...spec, side: 2 }).margin[3]], [7.2, 2, 2]);
  });
});

test('the short reasons: the adviser\'s own short words, else the first rule the figures meet', () => {
  const row = (action: string, rationale = ''): ScenarioRow => ({ id: 'r', action, holdingIds: ['h'], client: 'combined', rationale } as unknown as ScenarioRow);
  const [beta, gamma, tiny, flexi] = NOW.a.funds as [Fund, Fund, Fund, Fund];
  const say = (r: ScenarioRow, sold: Fund | null, bought: Fund[]): string => shortReason(r, NOW, THEN, sold, bought);
  assert.equal(say(row('Exit', 'Overlap with large-cap core.'), beta, [gamma]), 'Overlap with large-cap core');
  assert.equal(say(row('Exit', 'A long rationale that explains at length why this holding is sold.'), beta, [gamma]), 'Stronger mid cap fund');
  // the gap that makes a record stronger, and the switch of plan
  const near = (sharpe: number): Fund => ({ ...gamma, key: 'near', m: m({ sharpe, alpha: 0.4 }) });
  assert.equal(say(row('Exit'), beta, [near(0.81)]), 'Stronger mid cap fund');
  assert.equal(say(row('Exit'), beta, [near(0.72)]), 'Fewer mid cap funds');
  assert.equal(shortReason(row('Exit'), THEN, THEN, { ...beta, m: m({ sharpe: 0.71, alpha: -0.3 }) }, [near(0.72)]), 'Exit the holding');
  assert.equal(shortReason(row('Exit'), THEN, THEN, beta, [near(0.72)]), 'Weak risk-adjusted record');
  assert.equal(shortReason(row('Exit'), NOW, THEN, beta, [beta], true), 'Switch to the Direct plan');
  assert.equal(say(row('Exit'), beta, [beta]), 'Switch of plan, same fund');
  assert.deepEqual(['Core Fund-Dir(G)', 'Core Fund Direct Plan', 'Core Fund-Reg(G)'].map(isDirectPlan), [true, true, false]);
  assert.equal(say(row('Exit'), tiny, [gamma]), 'Consolidate small holding');
  assert.equal(say(row('Exit'), gamma, [beta]), 'Fewer mid cap funds');
  assert.equal(say(row('Exit'), flexi, [gamma]), 'Move to mid cap');
  assert.equal(say(row('Exit'), beta, []), 'Exit and raise cash');
  assert.equal(say(row('Exit'), beta, [{ ...gamma, asset: 'Debt' }]), 'Move to debt');
  assert.equal(say(row('Exit'), null, [gamma]), 'Exit the holding');
  assert.deepEqual([say(row('Retain'), null, []), say(row('Top-Up'), null, []), say(row('New Addition'), null, [])], ['Retain', 'Add to existing fund', 'Add a new fund']);
});
