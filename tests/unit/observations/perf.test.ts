// covers: I-34 M5b D-030 D-029 D-023 E-132 E-147 E-148
// Rules batch 3 (rule bank docs/new-build/observation-rule-bank.md §6.5 PERF-06, PERF-07, PERF-10), registered, and the
// adapter's returns paths (app/src/observations/adapter.ts returnsMetricsOf) on the real engines' output. Known answers
// of the A26 ticket: PERF-06 3Y 12.00 vs 13.50 and 1Y 8.00 vs 9.00 = attention; 3Y 13.50 vs 13.50 = not behind.
// PERF-07 A 20% at 3Y 10.00, B 5% at 13.50 fires (3.50), 13.00 fires (3.00), 12.99 silent. PERF-10 DE 20% of equity,
// 9.00 vs 12.50 fires; coverage 0.70 qualified; 0.40 silent with PARTIAL COVERAGE. Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules, fillTemplate, ruleProblems } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { lintObservationText } from '../../../app/src/observations/lint.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { PERF_06, PERF_06_MONITOR_TEXT, PERF_06_SWITCH_TEXT } from '../../../app/src/observations/rules/perf-06.ts';
import { PERF_07 } from '../../../app/src/observations/rules/perf-07.ts';
import { PERF_10 } from '../../../app/src/observations/rules/perf-10.ts';
import { RETURNS_PATHS, returnsMetricsOf } from '../../../app/src/observations/adapter.ts';
import type { ObservationInput, RuleResult } from '../../../app/src/model/observation.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { WeightedReturn } from '../../../app/src/model/returns.ts';
import type { BenchRecord, PerformanceSources, PerfRecord } from '../../../app/src/engine/returns/performance.ts';
import { computePerformance } from '../../../app/src/engine/returns/performance.ts';
import { portfolioQuants } from '../../../app/src/engine/returns/quants.ts';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { dayToIso } from '../../../app/src/engine/dates.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';

type Metrics = Record<string, Value<unknown>>;
const AS_OF = '2026-10-31';
const input = (metrics: Metrics): ObservationInput => ({ scopeKey: 'family', mode: 'RO', asOf: AS_OF, metrics });
const run1 = (rule: AnyRule, metrics: Metrics): RuleResult => evaluateRules([rule], input(metrics)).results[0]!;
const composed = (rule: AnyRule, metrics: Metrics) => composeRun(evaluateRules([rule], input(metrics)), [rule]);
const shownTexts = (rule: AnyRule, metrics: Metrics) => composed(rule, metrics).shown.map((c) => c.text?.full);
const fired = (r: RuleResult) => { assert.equal(r.kind, 'fired', JSON.stringify(r)); return r.kind === 'fired' ? r.observations : []; };
const val = <T>(v: T, extra: { coverage?: number; asOf?: string } = {}): Value<T> => ({
  kind: 'value', v, unit: typeof v === 'number' ? 'pct' : 'label', prov: { sources: ['src-a'], method: 'test', asOf: extra.asOf ?? AS_OF },
  ...(extra.coverage !== undefined ? { coverage: extra.coverage } : {}),
});
const gap: Value<unknown> = { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'not supplied' };
const row = (key: string, o: Record<string, unknown>) => ({ key, name: `${key} Fund`, category: 'Flexi Cap Fund', bench: 'Nifty 500 - TRI', ...o });

describe('PERF-06 persistent trailing laggards', () => {
  test('3Y 12.00 vs 13.50 and 1Y 8.00 vs 9.00: attention on two tenors; the owner\'s singular sentence printed whole (W-82, W-93)', () => {
    const m = { 'perf.byFund.vsBenchmark': val([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 })]), 'quants.fundShare': val([{ key: 'Alpha', pct: 25 }]) };
    const [o] = fired(run1(PERF_06, m));
    assert.equal(o!.severity, 'attention');
    assert.deepEqual(o!.evidence.map((e) => [e.metric, e.value]), [
      ['perf.byFund[Alpha].r1y-vs-bm1y', 'Alpha Fund 1Y: 8.00% against Nifty 500 - TRI 9.00%, 1.00 pp behind'],
      ['perf.byFund[Alpha].r3y-vs-bm3y', 'Alpha Fund 3Y: 12.00% against Nifty 500 - TRI 13.50%, 1.50 pp behind'],
    ]);
    assert.equal(o!.affectedShare, 0.25);
    assert.deepEqual(fillTemplate(PERF_06_SWITCH_TEXT, o!.fills!), { text: 'Alpha Fund lags on both the 1Y and 3Y readings, so it warrants a switch review rather than continued monitoring.' });
    assert.deepEqual(fillTemplate(PERF_06_MONITOR_TEXT, o!.fills!), { unfilled: 'monitor_readings' }, 'W-93: no monitoring sentence on an attention');
    assert.deepEqual(shownTexts(PERF_06, m), [
      'Alpha Fund lags on both the 1Y and 3Y readings, so it warrants a switch review rather than continued monitoring. Alpha Fund 1Y: 8.00% against Nifty 500 - TRI 9.00%, 1.00 pp behind; Alpha Fund 3Y: 12.00% against Nifty 500 - TRI 13.50%, 1.50 pp behind.',
    ]);
  });

  test('3Y 13.50 vs 13.50 is not behind: silent', () => {
    const r = run1(PERF_06, { 'perf.byFund.vsBenchmark': val([row('Alpha', { r3y: 13.5, bm3y: 13.5 })]) });
    assert.equal(r.kind, 'silent');
  });

  test('behind on one tenor only (a missing tenor is neither behind nor ahead): watch, one evidence item per fund, the monitoring sentence (W-93)', () => {
    const m = { 'perf.byFund.vsBenchmark': val([row('Alpha', { r1y: 8, bm1y: 9, bm3y: 13.5 }), row('Beta', { r1y: 7, bm1y: 9, r3y: 14, bm3y: 13.5 })]) };
    const obs = fired(run1(PERF_06, m));
    assert.equal(obs.length, 1);
    assert.equal(obs[0]!.severity, 'watch');
    assert.equal(obs[0]!.evidence.length, 3, 'one item per fund per tenor with both figures (W-101 fix 1: Beta\'s 3Y ahead too)');
    assert.equal(obs[0]!.affectedShare, 0, 'no shares supplied: 0, a default awaiting the owner');
    assert.deepEqual(fillTemplate(PERF_06_SWITCH_TEXT, obs[0]!.fills!), { unfilled: 'lag_readings' });
    const c = composed(PERF_06, m);
    assert.deepEqual(c.shown.map((x) => [x.observation.severity, x.text!.parts.diagnosis, x.text!.parts.evidence, x.text!.parts.implication]), [['watch', '',
      'Alpha Fund 1Y: 8.00% against Nifty 500 - TRI 9.00%, 1.00 pp behind; Beta Fund 1Y: 7.00% against Nifty 500 - TRI 9.00%, 2.00 pp behind; Beta Fund 3Y: 14.00% against Nifty 500 - TRI 13.50%, 0.50 pp ahead.',
      'Alpha Fund and Beta Fund lag on the 1Y reading only, so they warrant continued monitoring.']],
    'W-53c: the switch-review diagnosis is left out; W-93: the watch says continued monitoring');
  });

  test('behind on all three tenors (Alpha) and on 3Y and 5Y (Beta): two findings, all three named for Alpha (W-101)', () => {
    const m = { 'perf.byFund.vsBenchmark': val([
      row('Alpha', { r1y: 1, bm1y: 2, r3y: 1, bm3y: 2, r5y: 1, bm5y: 2 }), row('Beta', { r3y: 1, bm3y: 2, r5y: 1, bm5y: 2 }),
    ]) };
    const obs = fired(run1(PERF_06, m));
    assert.deepEqual(obs.map((o) => [o.severity, o.subject, fillTemplate(PERF_06_SWITCH_TEXT, o.fills!)]), [
      ['attention', 'behind on 1Y+3Y+5Y', { text: 'Alpha Fund lags on all three readings, 1Y, 3Y and 5Y, so it warrants a switch review rather than continued monitoring.' }],
      ['attention', 'behind on 3Y+5Y', { text: 'Beta Fund lags on both the 3Y and 5Y readings, so it warrants a switch review rather than continued monitoring.' }],
    ]);
  });

  test('no comparable tenor anywhere: the input is missing, so "not evaluated" with the reason', () => {
    const r = run1(PERF_06, { 'perf.byFund.vsBenchmark': gap });
    assert.equal(r.kind, 'not-evaluated');
  });
});

describe('PERF-07 weight against quality inside a category', () => {
  const m = (b3y: number, cat2 = 'flexi  cap FUND', bench?: number): Metrics => ({
    'perf.byFund': val([row('A', { r3y: 10, ...(bench !== undefined ? { bm3y: bench } : {}) }), row('B', { r3y: b3y, category: cat2, ...(bench !== undefined ? { bm3y: bench } : {}) })]),
    'quants.fundShare': val([{ key: 'A', pct: 20 }, { key: 'B', pct: 5 }]),
  });
  test('A 20% at 10.00, B 5% at 13.50: gap 3.50 fires (case and spaces ignored); 13.00 (3.00) fires; 12.99 silent', () => {
    const [o] = fired(run1(PERF_07, m(13.5)));
    assert.equal(o!.severity, 'attention');
    assert.equal(o!.affectedShare, 0.2);
    assert.deepEqual(o!.evidence.map((e) => [e.metric, e.value]), [['perf.byFund[A].r3y', 10], ['quants.fundShare[A]', 20], ['perf.byFund[B].r3y', 13.5], ['quants.fundShare[B]', 5]]);
    // W-116 (D28): with a benchmark 3Y each fund gains one label item, PERF-06's own 3Y line, after its share item
    assert.deepEqual(fired(run1(PERF_07, m(13.5, 'Flexi Cap Fund', 12)))[0]!.evidence.map((e) => [e.metric, e.value]), [
      ['perf.byFund[A].r3y', 10], ['quants.fundShare[A]', 20], ['perf.byFund[A].r3y-vs-bm3y', 'A Fund 3Y: 10.00% against Nifty 500 - TRI 12.00%, 2.00 pp behind'],
      ['perf.byFund[B].r3y', 13.5], ['quants.fundShare[B]', 5], ['perf.byFund[B].r3y-vs-bm3y', 'B Fund 3Y: 13.50% against Nifty 500 - TRI 12.00%, 1.50 pp ahead'],
    ]);
    fired(run1(PERF_07, m(13)));
    assert.equal(run1(PERF_07, m(12.99)).kind, 'silent');
    assert.equal(run1(PERF_07, m(13.5, 'Large Cap Fund')).kind, 'silent', 'another category');
  });

  test('the text only when the weak fund lags and the strong one beats the same benchmark; else withheld', () => {
    // W-116: the evidence part (D18/D28) follows the unchanged sentence
    assert.deepEqual(shownTexts(PERF_07, m(13.5, 'Flexi Cap Fund', 12)), [
      'A Fund lag the same benchmark that B Fund beat. A Fund 3Y: 10.00% against Nifty 500 - TRI 12.00%, 2.00 pp behind; B Fund 3Y: 13.50% against Nifty 500 - TRI 12.00%, 1.50 pp ahead.',
    ]);
    assert.deepEqual(shownTexts(PERF_07, m(13.5)), [], 'no benchmark 3Y: withheld');
    assert.deepEqual(shownTexts(PERF_07, m(13.5, 'Flexi Cap Fund', 9)), [], 'both ahead of the benchmark: withheld');
  });

  test('a share missing: the list is missing, so "not evaluated"', () => {
    assert.equal(run1(PERF_07, { ...m(13.5), 'quants.fundShare': gap }).kind, 'not-evaluated');
  });
});

describe('PERF-10 direct equity against managed sleeves', () => {
  const m = (de: number, mf: number, o: { share?: number; mfCov?: number; deAsOf?: string } = {}): Metrics => ({
    'de.portfolio.r3y': val(de, { asOf: o.deAsOf ?? '2026-10-31' }),
    'perf.portfolio.r3y': val(mf, { ...(o.mfCov !== undefined ? { coverage: o.mfCov } : {}) }),
    'de.shareOfEquity': val(o.share ?? 20),
  });
  test('DE 20% of equity, 9.00 vs 12.50 fires, the bank\'s sentence without the {eq_ret} clause (no engine gives it)', () => {
    const [o] = fired(run1(PERF_10, m(9, 12.5)));
    assert.equal(o!.severity, 'attention');
    assert.deepEqual(shownTexts(PERF_10, m(9, 12.5)), ['Direct equity is what is holding the portfolio back: the direct book shows 9.00% against 12.50% for the mutual fund book.']);
  });
  test('thresholds: a gap of exactly 3 fires, 2.99 silent; 14.99% of equity silent; different months silent', () => {
    fired(run1(PERF_10, m(9.5, 12.5)));
    assert.equal(run1(PERF_10, m(9.51, 12.5)).kind, 'silent');
    assert.equal(run1(PERF_10, m(9, 12.5, { share: 14.99 })).kind, 'silent');
    fired(run1(PERF_10, m(9, 12.5, { share: 15 })));
    assert.equal(run1(PERF_10, m(9, 12.5, { deAsOf: '2026-09-30' })).kind, 'silent');
    fired(run1(PERF_10, m(9, 12.5, { deAsOf: '2026-10-30' })));
  });
  test('coverage 0.70 carries the qualifier and PARTIAL COVERAGE; 0.40 is silent with PARTIAL COVERAGE', () => {
    const [o] = fired(run1(PERF_10, m(9, 12.5, { mfCov: 0.7 })));
    assert.equal(o!.dataQuality.status, 'PARTIAL COVERAGE');
    assert.deepEqual(shownTexts(PERF_10, m(9, 12.5, { mfCov: 0.7 })), [
      'Direct equity is what is holding the portfolio back: the direct book shows 9.00% against 12.50% for the mutual fund book (return data covers 100.00% of the direct equity value and 70.00% of the mutual fund value).',
    ]);
    const low = run1(PERF_10, m(9, 12.5, { mfCov: 0.4 }));
    assert.ok(low.kind === 'silent' && low.status === 'PARTIAL COVERAGE');
  });
  test('the blended equity clause when an engine supplies it', () => {
    assert.deepEqual(shownTexts(PERF_10, { ...m(9, 12.5), 'perf.equity.blended.r3y': val(11.2) }), [
      'Direct equity is what is holding the portfolio back: the direct book shows 9.00% against 12.50% for the mutual fund book, pulling blended equity to 11.20%.',
    ]);
  });
  test('an as-on of 31 Oct 2026 gives one month in any time zone (a DayNumber, no local Date)', () => {
    assert.equal(dayToIso(20757 as DayNumber).slice(0, 7), '2026-10');
  });
});

describe('batch 3 together', () => {
  test('registered after batch 1; well-formed; driver and quadrants equal §6.10; every text passes the lint', () => {
    assert.deepEqual(RULES.map((r) => r.id).slice(5, 8), ['PERF-06', 'PERF-07', 'PERF-10']); // W-60: DIV-08 and DIV-09 are appended after them
    for (const r of [PERF_06, PERF_07, PERF_10]) assert.deepEqual(ruleProblems(r), [], r.id);
    assert.deepEqual([PERF_06, PERF_07, PERF_10].map((r) => [r.driver, [...r.swot]]), [['return', ['T']], ['return', ['W']], ['return', ['W']]]);
    const texts = [
      'Alpha Fund lags on both the 1Y and 3Y readings, so it warrants a switch review rather than continued monitoring.',
      'Alpha Fund lags on both the 1Y and 5Y readings, so it warrants a switch review rather than continued monitoring.',
      'Alpha Fund lags on all three readings, 1Y, 3Y and 5Y, so it warrants a switch review rather than continued monitoring.',
      // W-116: the RB text with its evidence part (D18/D28), on a benchmark name without " - " (the hyphen lint is pinned below)
      'A Fund lag the same benchmark that B Fund beat comfortably: the better Flexi Cap Fund managers are carrying the smaller cheques. A Fund 3Y: 10.00% against Index X 12.00%, 2.00 pp behind; B Fund 3Y: 13.50% against Index X 12.00%, 1.50 pp ahead.',
      'Direct equity is what is holding the portfolio back: the direct book shows 9.00% against 12.50% for the mutual fund book (return data covers 100.00% of the direct equity value and 70.00% of the mutual fund value).',
    ];
    for (const t of texts) assert.deepEqual(lintObservationText(t), [], t);
    // W-116: the RB text as composed on the real benchmark name; " - " of "Nifty 500 - TRI" is reported by the report-only
    // hyphen lint (as PERF-06's lines already are), and nothing else
    const rb = composeRun(evaluateRules([PERF_07], { scopeKey: 'family', mode: 'RB', asOf: '2026-10-31', metrics: {
      'perf.byFund': val([row('A', { r3y: 10, bm3y: 12 }), row('B', { r3y: 13.5, bm3y: 12 })]), 'quants.fundShare': val([{ key: 'A', pct: 20 }, { key: 'B', pct: 5 }]),
    } } as never), [PERF_07]).shown[0]!.text!.full;
    assert.equal(rb, 'A Fund lag the same benchmark that B Fund beat comfortably: the better Flexi Cap Fund managers are carrying the smaller cheques. A Fund 3Y: 10.00% against Nifty 500 - TRI 12.00%, 2.00 pp behind; B Fund 3Y: 13.50% against Nifty 500 - TRI 12.00%, 1.50 pp ahead.');
    assert.deepEqual(lintObservationText(rb).map((f) => f.rule), ['D-029 hyphen as dash']);
  });
});

// ---- The adapter on the real engines' output
const day = (d: number): Value<DayNumber> => ({ kind: 'value', v: d as DayNumber, unit: 'date', prov: { sources: [], method: 't' } });
const OCT31 = 20757;
let n = 0;
function h(name: string, cmv: number, client: string, key: string, category = 'Flexi Cap Fund'): Holding {
  n += 1;
  return {
    id: `p${n}`, instrumentName: name, product: 'Mutual Funds', assetClass: 'Equity', categoryLabel: category, inclusion: { status: 'included' },
    clientId: client, clientLabel: null, cmv: { kind: 'value', v: cmv, unit: 'cr', prov: { sources: [], method: 't' } },
    instrument: { productClass: 'MF', nameKey: name, vendorKey: key, resolution: { method: 'name-match', confidence: 'exact' } },
  } as unknown as Holding;
}
const rec = (r: Record<string, number | null>): PerfRecord => ({ aum: 100, inception: '2015-01-01', r });
const MF: Record<string, PerfRecord> = { 'A Flexi-Reg(G)': rec({ '1Y': 8, '3Y': 12, '5Y': null }), 'B Flexi-Reg(G)': rec({ '1Y': 10, '3Y': 16, '5Y': 13 }) };
const BENCH: Record<string, BenchRecord> = { nifty500: { name: 'Nifty 500 - TRI', r: { '1Y': 9, '3Y': 13.5, '5Y': 12 } } };
const SRC = (benchAsOn = OCT31): PerformanceSources => ({
  MF, MF_DIRECT: null, PMS: null, AIF: null, SIF: null, STOCK: null, BENCH,
  asOn: { MF: day(OCT31), BENCH: day(benchAsOn) }, rules: parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES')),
});
const H = [h('A Flexi', 3, 'c1', 'A Flexi-Reg(G)'), h('A Flexi', 1, 'c2', 'A Flexi-Reg(G)'), h('B Flexi', 1, 'c2', 'B Flexi-Reg(G)')];
const FIG = (v: number, asOn: Value<DayNumber>): WeightedReturn => ({
  scope: 'family', tenor: '3y', value: { kind: 'value', v, unit: 'pct', prov: { sources: [], method: 't' } }, source: 'embedded-mf-monitor', asOn,
  coverage: { share: 1, basis: 'mf-value', included: 1, excluded: 0 },
});

describe('the adapter\'s returns paths (copied, never computed)', () => {
  const perf = computePerformance(H, SRC());
  const q = portfolioQuants(H, perf, { scope: 'family' });
  const metrics = returnsMetricsOf({ quants: q, mfR3y: FIG(12.5, day(OCT31)), deR3y: FIG(9, day(OCT31)) }, 'family');

  test('perf.byFund: one row per scheme key across clients, the engine\'s figures, a missing tenor absent (never 0)', () => {
    const rows = (metrics['perf.byFund'] as { v: Array<Record<string, unknown>> }).v;
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0], { key: 'A Flexi-Reg(G)', name: 'A Flexi', category: 'Flexi Cap Fund', bench: 'Nifty 500 - TRI', r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5, bm5y: 12 });
    const shares = (metrics['quants.fundShare'] as { v: Array<{ key: string; pct: number }> }).v;
    assert.deepEqual(shares.map((s) => [s.key, Math.round(s.pct * 1e9) / 1e9]), [['A Flexi-Reg(G)', 80], ['B Flexi-Reg(G)', 20]]);
    assert.equal(metrics['perf.portfolio.r3y']!.kind === 'value' && metrics['perf.portfolio.r3y']!.prov.asOf, '2026-10-31');
  });

  test('on the real figures: PERF-06 attention for A (1Y 8 vs 9, 3Y 12 vs 13.5); PERF-07 fires (A 80% at 12, B 20% at 16); PERF-10 not evaluated without a share of equity above 0', () => {
    const run = evaluateRules([PERF_06, PERF_07, PERF_10], input(metrics));
    const [p6, p7, p10] = run.results;
    assert.equal(fired(p6!)[0]!.severity, 'attention');
    assert.equal(fired(p7!).length, 1);
    assert.equal(p10!.kind, 'silent', 'no direct equity: 0% of equity, under the 15% bar');
    const texts = composeRun(run, [PERF_06, PERF_07, PERF_10]).shown.map((x) => x.text?.full);
    // W-116: a prefix test (the evidence part follows the sentence), and the lines equal PERF-06's 3Y line for A on the same run
    const p7text = texts.find((t) => t?.startsWith('A Flexi lag the same benchmark that B Flexi beat. '));
    assert.ok(p7text !== undefined, texts.join('\n'));
    assert.equal(p7text, 'A Flexi lag the same benchmark that B Flexi beat. A Flexi 3Y: 12.00% against Nifty 500 - TRI 13.50%, 1.50 pp behind; B Flexi 3Y: 16.00% against Nifty 500 - TRI 13.50%, 2.50 pp ahead.');
    const p6line = (fired(p6!)[0]!.evidence.find((e) => e.metric.endsWith('.r3y-vs-bm3y'))!).value;
    assert.ok(p7text.includes(`${String(p6line)};`), String(p6line));
  });

  test('dates differ: no comparable fund, perf.byFund.vsBenchmark missing with "dates differ"; PERF-06 not evaluated', () => {
    const m2 = returnsMetricsOf({ quants: portfolioQuants(H, computePerformance(H, SRC(OCT31 - 31)), { scope: 'family' }), mfR3y: null, deR3y: null }, 'family');
    const v = m2['perf.byFund.vsBenchmark']!;
    assert.ok(v.kind === 'missing' && /dates differ/.test(v.reason));
    assert.equal(run1(PERF_06, m2).kind, 'not-evaluated');
  });

  test('a figure with no as-on date is missing (never assumed of the same month); no returns argument: every path missing', () => {
    const m3 = returnsMetricsOf({ quants: q, mfR3y: FIG(12.5, { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'x' }), deR3y: null }, 'family');
    assert.equal(m3['perf.portfolio.r3y']!.kind, 'missing');
    assert.equal(run1(PERF_10, m3).kind, 'not-evaluated');
    const none = returnsMetricsOf(undefined, 'family');
    for (const p of RETURNS_PATHS) assert.equal(none[p]!.kind, 'missing', p);
  });
});
