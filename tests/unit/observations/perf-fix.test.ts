// covers: I-34 M5b D-029 D-030 E-132 REQ-043
// Review V-50 of rules batch 3, fixed (W-53b). M1: a text part that fails the no-advice guard is withheld, the passing parts
// print verbatim, and the withheld part reads "wording awaiting the owner" (a default awaiting the owner); with no passing
// part the observation is not shown, its reason and evidence listed, and the Review Only snapshot keeps the family's
// neutral line. M2: PERF-06's evidence names the benchmark and gives both figures and the difference, one item per tenor.
// L4: the adapter refuses returns of another scope. Example rules and synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { defineRule, evaluateRules, isNumber } from '../../../app/src/observations/framework.ts';
import type { AnyRule, PartTemplates } from '../../../app/src/observations/framework.ts';
import { ADVICE_WORDS, composeRun, WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import { reviewOnlySnapshotSlots } from '../../../app/src/observations/snapshot.ts';
import { PERF_06 } from '../../../app/src/observations/rules/perf-06.ts';
import { RETURNS_PATHS, returnsMetricsOf, SCOPES_DIFFER } from '../../../app/src/observations/adapter.ts';
import { observationsVM } from '../../../app/src/views/observations-vm.ts';
import type { PortfolioQuants, WeightedReturn } from '../../../app/src/model/returns.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { exampleInput, figure } from '../../helpers/observation-example-rule.ts';

type Metrics = Record<string, Value<unknown>>;

/** A fund-quality rule id (PERF-05, in the snapshot's family) with the given templates, firing one attention finding. */
function rule(id: string, templates: PartTemplates): AnyRule {
  return defineRule({
    id, version: 1, family: 'performance', modes: ['RO', 'RB'], section: 'performance', driver: 'return', swot: [],
    inputs: { x: { path: 'example.pairPct', is: isNumber } }, thresholds: [],
    templates: { RO: templates },
    evaluate: (c) => [{ severity: 'attention', affectedShare: 0.4, subject: 's', evidence: [c.evidence('x')], fills: { name: 'Sample Fund' } }],
  });
}
const compose = (r: AnyRule) => composeRun(evaluateRules([r], exampleInput({ 'example.pairPct': figure(42.5) })), [r]);

describe('M1: a part that fails the no-advice guard is withheld, the others print', () => {
  test('the guard is the project\'s: should, consider, recommend, buy, sell, switch', () => {
    for (const w of ['should', 'Consider', 'recommend', 'buy', 'sell', 'switch']) assert.match(`a ${w} b`, ADVICE_WORDS, w);
    assert.doesNotMatch('the funds lag their benchmark', ADVICE_WORDS);
    assert.equal(WORDING_AWAITING_OWNER, 'wording awaiting the owner');
  });

  test('one part fails: shown; evidence and diagnosis verbatim, the failing part left out of the text (the card shows the fixed line)', () => {
    const c = compose(rule('PERF-05', { diagnosis: '{name} lags.', evidence: 'It rests on one figure,', implication: 'so it warrants a switch review.' }));
    assert.equal(c.shown.length, 1);
    const x = c.shown[0]!;
    assert.deepEqual(x.text!.parts, { evidence: 'It rests on one figure,', diagnosis: 'Sample Fund lags.', implication: '' });
    assert.deepEqual(x.withheldParts, ['implication']);
    assert.equal(x.text!.full, 'Sample Fund lags. It rests on one figure,', 'W-53c: the fixed line is never in the full text');
    const card = observationsVM(c, {}, []).groups[0]!.items[0]!;
    assert.deepEqual(card.parts.map((q) => [q.label, q.text]), [['Evidence', 'It rests on one figure,'], ['Diagnosis', 'Sample Fund lags.'], ['Implication', WORDING_AWAITING_OWNER]]);
    assert.doesNotMatch(x.text!.full, ADVICE_WORDS);
    const s = reviewOnlySnapshotSlots(c);
    assert.deepEqual(s.attention.map((a) => a.observation.ruleId), ['PERF-05']);
    assert.equal(s.families.find((f) => f.family === 'fund-quality')!.neutralFactNeeded, false);
  });

  test('no part passes: not shown, listed with the reason and its evidence; the snapshot keeps the neutral line', () => {
    const c = compose(rule('PERF-05', { diagnosis: 'You should sell {name}.', evidence: '', implication: '' }));
    assert.deepEqual(c.shown, []);
    assert.equal(c.suppressed.length, 1);
    assert.equal(c.suppressed[0]!.suppressedReason, WORDING_AWAITING_OWNER);
    assert.equal(c.suppressed[0]!.text, null);
    const s = reviewOnlySnapshotSlots(c);
    assert.deepEqual(s.attention, [], 'never a slot with an empty text');
    const fq = s.families.find((f) => f.family === 'fund-quality')!;
    assert.deepEqual([fq.firedIds.length, fq.neutralFactNeeded], [0, true]);
    const vm = observationsVM(c, {}, [rule('PERF-05', { diagnosis: 'x', evidence: '', implication: '' })]);
    assert.deepEqual(vm.suppressed.map((x) => [x.ruleId, x.reason]), [['PERF-05', `${WORDING_AWAITING_OWNER}; evidence: example.pairPct 42.50 (pct)`]]);
    assert.deepEqual(vm.suppressed[0]!.evidence, ['example.pairPct 42.50 (pct)']);
  });

  test('a clean rule is unchanged: no part withheld', () => {
    const c = compose(rule('PERF-05', { diagnosis: '{name} lags.', evidence: 'It rests on one figure,', implication: 'so it matters.' }));
    assert.equal(c.shown[0]!.withheldParts, undefined);
    assert.equal(c.shown[0]!.text!.full, 'Sample Fund lags. It rests on one figure, so it matters.');
  });
});

const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['MF_PERF', 'BENCH_RET'], method: 'test', asOf: '2026-10-31' } });
const row = (key: string, o: Record<string, unknown>) => ({ key, name: `${key} Fund`, category: 'Large Cap Fund', bench: 'Sample Benchmark TRI', ...o });
const run06 = (m: Metrics) => composeRun(evaluateRules([PERF_06], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: m }), [PERF_06]);

describe('M1 and M2 on PERF-06', () => {
  const m = { 'perf.byFund.vsBenchmark': val([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 })]), 'quants.fundShare': val([{ key: 'Alpha', pct: 75 }]) };

  test('3Y 12.00 vs 13.50 and 1Y 8.00 vs 9.00: attention, shown; the owner\'s singular sentence as the diagnosis, nothing withheld (W-82, W-93)', () => {
    const c = run06(m);
    assert.equal(c.shown.length, 1);
    const x = c.shown[0]!;
    assert.equal(x.observation.severity, 'attention');
    assert.equal(x.text!.parts.diagnosis, 'Alpha Fund lags on both the 1Y and 3Y readings, so it warrants a switch review rather than continued monitoring.');
    assert.equal(x.text!.parts.implication, '');
    assert.equal(x.withheldParts, undefined);
    assert.equal(x.text!.parts.evidence, 'Alpha Fund 1Y: 8.00% against Sample Benchmark TRI 9.00%, 1.00 pp behind; Alpha Fund 3Y: 12.00% against Sample Benchmark TRI 13.50%, 1.50 pp behind.');
    assert.deepEqual(x.lint, []);
  });

  test('M2: one evidence item per tenor, naming the benchmark, both figures and the difference', () => {
    const o = run06(m).shown[0]!.observation;
    assert.deepEqual(o.evidence.map((e) => [e.metric, e.value, e.unit]), [
      ['perf.byFund[Alpha].r1y-vs-bm1y', 'Alpha Fund 1Y: 8.00% against Sample Benchmark TRI 9.00%, 1.00 pp behind', 'label'],
      ['perf.byFund[Alpha].r3y-vs-bm3y', 'Alpha Fund 3Y: 12.00% against Sample Benchmark TRI 13.50%, 1.50 pp behind', 'label'],
    ]);
    assert.ok(o.evidence.every((e) => e.source === 'MF_PERF BENCH_RET' && e.asOf === '2026-10-31'));
  });

  test('the difference to two decimals: 8.99 against 9.00 is 0.01 pp behind, in line (W-93): no card on its own', () => {
    const c = run06({ 'perf.byFund.vsBenchmark': val([row('Beta', { r1y: 8.99, bm1y: 9 })]) });
    assert.equal(c.shown.length, 0, 'W-93: a gap under 0.10 pp is in line; a fund in line on every reading gets no card (owner question, option (a))');
    const d = run06({ 'perf.byFund.vsBenchmark': val([row('Beta', { r1y: 8.99, bm1y: 9, r3y: 10, bm3y: 12 })]) });
    assert.match(String(d.shown[0]!.observation.evidence[0]!.value), /8\.99% against Sample Benchmark TRI 9\.00%, in line \(0\.01 pp behind\)$/);
  });
});

const DAY = { kind: 'value', v: 20757 as DayNumber, unit: 'date', prov: { sources: [], method: 't' } } as Value<DayNumber>;
const FIG = (scope: string): WeightedReturn => ({
  scope, tenor: '3y', value: { kind: 'value', v: 12.5, unit: 'pct', prov: { sources: [], method: 't' } }, source: 'embedded-mf-monitor', asOn: DAY,
  coverage: { share: 1, basis: 'mf-value', included: 1, excluded: 0 },
} as WeightedReturn);
const Q = (scope: string): PortfolioQuants => ({
  scope, funds: [], rows: [], total: {} as PortfolioQuants['total'], sources: { returns: { source: 'MF_PERF', asOn: DAY }, risk: null },
  overlapNifty500: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'x' }, directEquityShareOfEquity: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'x' },
} as unknown as PortfolioQuants);

describe('L4: returns of another scope are refused', () => {
  test('quants, the MF 3Y and the DE 3Y of the same scope as the look-through: accepted', () => {
    const m = returnsMetricsOf({ quants: Q('client:c1'), mfR3y: FIG('client:c1'), deR3y: null }, 'client:c1');
    assert.ok(Object.values(returnsMetricsOf({ quants: Q('client:c1'), mfR3y: null, deR3y: null }, '')).every((v) => v.kind === 'missing'), 'an empty scope key is refused (W-53c)');
    const noScope = returnsMetricsOf({ quants: Q('client:c1'), mfR3y: FIG('client:c1'), deR3y: null }, undefined as never);
    assert.ok(Object.values(noScope).every((v) => v.kind === 'missing' && v.reason.startsWith(SCOPES_DIFFER)), 'no scope given: refused, never skipped (W-53c)');
    assert.equal(m['perf.portfolio.r3y']!.kind, 'value');
  });
  for (const [what, r] of [
    ['quants of the family on a client', { quants: Q('family'), mfR3y: null, deR3y: null }],
    ['the MF 3Y of the family on a client', { quants: Q('client:c1'), mfR3y: FIG('family'), deR3y: null }],
    ['the DE 3Y of another client', { quants: Q('client:c1'), mfR3y: null, deR3y: FIG('client:c2') }],
    ['a figure with no scope label', { quants: Q('client:c1'), mfR3y: FIG(''), deR3y: null }],
  ] as const) {
    test(`${what}: every returns path missing, "inputs are from different scopes"`, () => {
      const m = returnsMetricsOf(r as never, 'client:c1');
      for (const p of RETURNS_PATHS) {
        const v = m[p]!;
        assert.ok(v.kind === 'missing' && v.reason.startsWith(SCOPES_DIFFER), `${p}: ${JSON.stringify(v)}`);
      }
      assert.equal(SCOPES_DIFFER, 'inputs are from different scopes');
    });
  }
  test('a reason for a figure the caller does not have is carried (never "the caller supplied no figure" alone)', () => {
    const m = returnsMetricsOf({ quants: Q('family'), mfR3y: null, deR3y: null, deR3yWhy: 'E-148 is not computed on screen' }, 'family');
    const v = m['de.portfolio.r3y']!;
    assert.ok(v.kind === 'missing' && /E-148 is not computed on screen/.test(v.reason));
  });
  test('no returns at all, with the caller\'s reason', () => {
    const m = returnsMetricsOf(undefined, 'family', 'the performance tables are not computed');
    for (const p of RETURNS_PATHS) assert.ok(m[p]!.kind === 'missing' && /the performance tables are not computed/.test((m[p] as { reason: string }).reason), p);
  });
});
