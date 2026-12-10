// covers: I-34 M5b D-029 D-039 E-132
// Review V-50c B1 (W-53d): rounding to the printed precision keeps the sign. PERF-06 rounds each figure to two decimals as a
// signed number (views/format.ts displayRounded: Excel's rounding of the size, so a tie goes away from zero, -2.005 gives
// -2.01; a figure that rounds to zero is 0, never -0), compares the signed rounded figures, prints each as the performance
// tables print a percentage (formatIndian with "%": a hyphen-minus when negative, "0.00" unsigned) and prints the
// difference, benchmark minus fund on the rounded figures, only when the fund is behind. Through the rule and through the
// screen's view-model. PERF-07 and PERF-10 gaps with negative 3Y figures; Quants with negative fund returns.
// Synthetic names and figures only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { behindLine, behindTenors, PERF_06 } from '../../../app/src/observations/rules/perf-06.ts';
import { PERF_07 } from '../../../app/src/observations/rules/perf-07.ts';
import { PERF_10 } from '../../../app/src/observations/rules/perf-10.ts';
import { observationsVM } from '../../../app/src/views/observations-vm.ts';
import { displayRounded } from '../../../app/src/views/format.ts';
import { portfolioQuants } from '../../../app/src/engine/returns/quants.ts';
import type { Value } from '../../../app/src/model/value.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';

const val = <T>(v: T, asOf = '2026-10-31'): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['MF_PERF', 'BENCH_RET'], method: 'test', asOf } });
const row = (key: string, o: Record<string, unknown>) => ({ key, name: `${key} Fund`, category: 'Large Cap Fund', bench: 'Sample Benchmark TRI', ...o });
const compose = (rule: AnyRule, metrics: Record<string, Value<unknown>>) =>
  composeRun(evaluateRules([rule], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics }), [rule]);
const cards06 = (funds: unknown[]) => observationsVM(compose(PERF_06, { 'perf.byFund.vsBenchmark': val(funds) }), {}, [PERF_06]).groups.flatMap((g) => g.items);
const evidenceOf = (funds: unknown[]) => cards06(funds).map((c) => c.parts.find((p) => p.label === 'Evidence')?.text ?? '');

describe('B1: PERF-06 keeps the sign of every return', () => {
  test('the rounding: signed, a tie away from zero (-2.005 gives -2.01, 2.005 gives 2.01); -0.004 gives 0, never -0', () => {
    assert.equal(displayRounded(-2.005, 2), -2.01);
    assert.equal(displayRounded(2.005, 2), 2.01);
    assert.ok(Object.is(displayRounded(-0.004, 2), 0));
  });

  test('-5 against -2: behind, "-5.00% against <benchmark> -2.00%, 3.00 pp behind"', () => {
    const f = row('A', { r1y: -5, bm1y: -2 });
    assert.deepEqual(behindTenors(f), ['1Y']);
    assert.equal(behindLine(f, '1Y'), 'A Fund 1Y: -5.00% against Sample Benchmark TRI -2.00%, 3.00 pp behind');
    assert.deepEqual(evidenceOf([f]), ['A Fund 1Y: -5.00% against Sample Benchmark TRI -2.00%, 3.00 pp behind.']);
  });

  test('-2 against -5: ahead, not behind; no card', () => {
    assert.deepEqual(behindTenors(row('A', { r1y: -2, bm1y: -5 })), []);
    assert.deepEqual(cards06([row('A', { r1y: -2, bm1y: -5 })]), []);
  });

  test('-2 against 3: behind by 5.00', () => {
    assert.deepEqual(evidenceOf([row('A', { r3y: -2, bm3y: 3 })]), ['A Fund 3Y: -2.00% against Sample Benchmark TRI 3.00%, 5.00 pp behind.']);
  });

  test('2 against -3: not behind', () => {
    assert.deepEqual(behindTenors(row('A', { r3y: 2, bm3y: -3 })), []);
    assert.deepEqual(cards06([row('A', { r3y: 2, bm3y: -3 })]), []);
  });

  test('-0.004 against 0.004: prints 0.00 against 0.00, not behind; never "-0.00"', () => {
    assert.deepEqual(behindTenors(row('A', { r1y: -0.004, bm1y: 0.004 })), []);
    assert.deepEqual(cards06([row('A', { r1y: -0.004, bm1y: 0.004 })]), []);
    // the same figures beside a tenor that is behind: the zero tenor prints "level" (W-101 fix 1), and nothing prints "-0.00"
    const ev = evidenceOf([row('A', { r1y: -0.004, bm1y: 0.004, r3y: -1, bm3y: 1 })]).join(' ');
    assert.doesNotMatch(ev, /-0\.00/);
    assert.match(ev, /A Fund 1Y: 0\.00% against Sample Benchmark TRI 0\.00%, level/);
  });

  test('behind on one negative tenor and one positive tenor: attention, both lines right', () => {
    const cs = cards06([row('A', { r1y: -6.5, bm1y: -4.25, r3y: 9, bm3y: 11.5 })]);
    assert.equal(cs.length, 1);
    assert.equal(cs[0]!.severity, 'attention');
    assert.deepEqual(cs[0]!.parts.map((p) => [p.label, p.text]).slice(0, 2), [
      ['Evidence', 'A Fund 1Y: -6.50% against Sample Benchmark TRI -4.25%, 2.25 pp behind; A Fund 3Y: 9.00% against Sample Benchmark TRI 11.50%, 2.50 pp behind.'],
      ['Diagnosis', 'A Fund lags on both the 1Y and 3Y readings, so it warrants a switch review rather than continued monitoring.'],
    ]);
  });
});

describe('B1: PERF-07 and PERF-10 gaps with negative 3Y figures', () => {
  const m07 = (aPct: number, bPct: number) => ({
    'perf.byFund': val([row('A', { r3y: -4, bm3y: -2, category: 'Flexi Cap Fund' }), row('B', { r3y: -0.5, bm3y: -2, category: 'Flexi Cap Fund' })]),
    'quants.fundShare': val([{ key: 'A', pct: aPct }, { key: 'B', pct: bPct }]),
  });
  test('PERF-07: A 20% at -4.00, B 5% at -0.50: gap 3.50 fires, the sentence prints; the weights reversed: silent', () => {
    const c = compose(PERF_07, m07(20, 5));
    // W-116: the evidence part (PERF-06's 3Y line form) follows the unchanged sentence; negatives with a hyphen-minus
    assert.deepEqual(c.shown.map((x) => x.text!.full), ['A Fund lag the same benchmark that B Fund beat. A Fund 3Y: -4.00% against Sample Benchmark TRI -2.00%, 2.00 pp behind; B Fund 3Y: -0.50% against Sample Benchmark TRI -2.00%, 1.50 pp ahead.']);
    assert.deepEqual(c.shown[0]!.observation.evidence.filter((e) => e.metric.endsWith('.r3y')).map((e) => e.value), [-4, -0.5]);
    assert.equal(evaluateRules([PERF_07], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: m07(5, 20) }).results[0]!.kind, 'silent');
  });
  test('PERF-10: direct equity -4.00 against the MF book -0.50 (gap 3.50) fires and prints both signs; -0.50 against -4.00 is silent', () => {
    const m = (de: number, mf: number) => ({ 'de.portfolio.r3y': val(de), 'perf.portfolio.r3y': val(mf), 'de.shareOfEquity': val(20) });
    assert.deepEqual(compose(PERF_10, m(-4, -0.5)).shown.map((x) => x.text!.full), [
      'Direct equity is what is holding the portfolio back: the direct book shows -4.00% against -0.50% for the mutual fund book.',
    ]);
    assert.equal(evaluateRules([PERF_10], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: m(-0.5, -4) }).results[0]!.kind, 'silent');
    assert.deepEqual(compose(PERF_10, m(-3.004, 0.001)).shown.map((x) => x.text!.full), [
      'Direct equity is what is holding the portfolio back: the direct book shows -3.00% against 0.00% for the mutual fund book.',
    ], 'a figure that rounds to zero prints "0.00", never "-0.00"');
    assert.deepEqual(compose(PERF_10, m(-3.5, -0.004)).shown.map((x) => x.text!.full), [
      'Direct equity is what is holding the portfolio back: the direct book shows -3.50% against 0.00% for the mutual fund book.',
    ]);
  });
});

describe('B1: Quants keeps the sign of a weighted return', () => {
  test('50% at -10 and 50% at +4: -3.00', () => {
    const fund = (key: string, cr: number, r3: number) => ({ key, name: key, category: 'Flexi Cap Fund', holdingIds: [key], valueCr: val(cr), r: { '1Y': val(r3), '3Y': val(r3), '5Y': val(r3) } });
    // portfolioQuants over a performance result with two funds of one group, each held once at 5 Cr
    const h = (id: string) => ({ id, instrumentName: id, product: 'Mutual Funds', assetClass: 'Equity', categoryLabel: 'Flexi Cap Fund', inclusion: { status: 'included' }, clientId: null, cmv: { kind: 'value', v: 5, unit: 'cr', prov: { sources: [], method: 't' } } });
    const asOn = { kind: 'value', v: 20757, unit: 'date', prov: { sources: [], method: 't' } };
    const perf = { regular: [{ key: 'Equity MF', asOn, benchAsOn: asOn, groups: [{ benchmarks: [], funds: [fund('F1', 5, -10), fund('F2', 5, 4)] }] }], direct: [], noDirectTwin: [], leftOut: [], weighted: null };
    const q = portfolioQuants([h('F1'), h('F2')] as never, perf as never, { scope: 'family' });
    const r3 = q.total.metrics.r3y;
    assert.ok(r3.kind === 'value' && Math.abs(r3.v - -3) < 1e-12, JSON.stringify(r3));
  });
});
