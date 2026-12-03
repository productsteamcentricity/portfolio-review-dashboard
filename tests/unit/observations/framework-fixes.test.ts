// covers: I-34 D-030 REQ-043 M5a
// Three defects of the first framework piece (review V-08, 3 Dec 2026), each pinned by a test that failed before the
// fix: (1) an input guard that throws stops only its own rule, which gets an error naming the input; (2) a rule that
// reads a threshold it did not declare, or declares one the table lacks, is an error, never a comparison against
// undefined; (3) one malformed finding leaves the rule's valid findings standing, and two findings on the same figures
// about different subjects are both kept with distinct ids. Also the rule bank's staleness rule (§4 item 3).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { OBSERVATION_THRESHOLDS } from '../../../app/src/observations/thresholds.ts';
import type { ThresholdTable } from '../../../app/src/observations/thresholds.ts';
import { EXAMPLE_RULE, exampleInput, figure } from '../../helpers/observation-example-rule.ts';

const input40 = exampleInput({ 'example.pairPct': figure(40) });

describe('fix 1: a throwing input guard', () => {
  test('gives that rule an error naming the input; the other rules still run', () => {
    const bad: AnyRule = {
      ...EXAMPLE_RULE, id: 'EXM-11',
      inputs: { pairPct: { path: 'example.pairPct', is: (_v: unknown): _v is number => { throw new Error('guard boom'); } } },
    };
    const run = evaluateRules([bad, EXAMPLE_RULE], input40);
    assert.deepEqual(run.results.map((r) => r.kind), ['error', 'fired']);
    assert.match((run.results[0] as { reason: string }).reason, /input pairPct \(example\.pairPct\).*guard boom/);
  });
});

describe('fix 2: thresholds a rule did not declare', () => {
  test('reading an undeclared key is an error, never a comparison against undefined', () => {
    // Declares only the high key but reads amc_cap_pct: before the fix, 1 < undefined was false and the rule fired.
    const sneaky: AnyRule = {
      ...EXAMPLE_RULE, id: 'EXM-12', thresholds: ['overlap_pair_high_pct'],
      evaluate: (c: { values: { pairPct: number }; t: Record<string, number>; evidence: (k: string) => unknown }) =>
        (c.values.pairPct < c.t['amc_cap_pct']! ? [] : [{ severity: 'watch', evidence: [c.evidence('pairPct')], affectedShare: 0.1 }]),
    } as AnyRule;
    const run = evaluateRules([sneaky, EXAMPLE_RULE], exampleInput({ 'example.pairPct': figure(1) }));
    assert.equal(run.results[0]!.kind, 'error');
    assert.match((run.results[0] as { reason: string }).reason, /amc_cap_pct is read but not declared/);
    assert.equal(run.results[1]!.kind, 'silent');
  });

  test('a declared key the table lacks is an error before the rule is called', () => {
    const values = { ...OBSERVATION_THRESHOLDS.values } as Record<string, number>;
    delete values['overlap_pair_very_high_pct'];
    const table = { ...OBSERVATION_THRESHOLDS, values } as ThresholdTable;
    const run = evaluateRules([EXAMPLE_RULE], input40, table);
    assert.equal(run.results[0]!.kind, 'error');
    assert.match((run.results[0] as { reason: string }).reason, /no value for overlap_pair_very_high_pct/);
  });
});

describe('fix 3: findings of one rule', () => {
  test('one malformed finding leaves the valid one standing', () => {
    const mixed: AnyRule = {
      ...EXAMPLE_RULE, id: 'EXM-13',
      evaluate: (c) => [
        { severity: 'watch', evidence: [c.evidence('pairPct')], affectedShare: 0.1 },
        { severity: 'loud', evidence: [c.evidence('pairPct')], affectedShare: 0.1 },
      ],
    };
    const r = evaluateRules([mixed], input40).results[0]!;
    assert.equal(r.kind, 'fired');
    if (r.kind !== 'fired') return;
    assert.equal(r.observations.length, 1);
    assert.deepEqual(r.problems, ['finding 2: unknown severity loud']);
  });

  test('same evidence, different subjects: both kept, with distinct ids', () => {
    const perHouse: AnyRule = {
      ...EXAMPLE_RULE, id: 'EXM-14',
      evaluate: (c) => ['House A', 'House B'].map((subject) => ({ severity: 'watch', evidence: [c.evidence('pairPct')], affectedShare: 0.1, subject })),
    };
    const r = evaluateRules([perHouse], input40).results[0]!;
    assert.equal(r.kind, 'fired');
    if (r.kind !== 'fired') return;
    assert.deepEqual(r.observations.map((o) => o.subject), ['House A', 'House B']);
    assert.notEqual(r.observations[0]!.id, r.observations[1]!.id);
  });

  test('every finding malformed: the rule is an error naming each', () => {
    const allBad: AnyRule = { ...EXAMPLE_RULE, id: 'EXM-15', evaluate: () => [{ severity: 'watch', evidence: [], affectedShare: 0 }] };
    const r = evaluateRules([allBad], input40).results[0]!;
    assert.deepEqual(r, { kind: 'error', ruleId: 'EXM-15', ruleVersion: 1, reason: 'finding 1: an observation needs evidence' });
  });
});

describe('staleness beyond the role\'s limit (rule bank §4 item 3)', () => {
  const withLimit: AnyRule = {
    ...EXAMPLE_RULE, id: 'EXM-16',
    inputs: { pairPct: { path: 'example.pairPct', is: EXAMPLE_RULE.inputs.pairPct.is, staleLimit: 'stale_valuation_days' } },
    thresholds: ['overlap_pair_high_pct', 'overlap_pair_very_high_pct', 'stale_valuation_days'],
  };
  const at = (staleAsOf: string) => evaluateRules([withLimit], exampleInput({ 'example.pairPct': figure(40, { stale: { asOf: staleAsOf } }) })).results[0]!;

  test('92 days before the review (the limit itself) still fires, marked STALE DATA', () => {
    const r = at('2026-06-30');
    assert.equal(r.kind, 'fired');
    assert.equal(r.kind === 'fired' && r.observations[0]!.dataQuality.status, 'STALE DATA');
  });

  test('93 days before: silent with STALE DATA and the reason', () => {
    assert.deepEqual(at('2026-06-29'), {
      kind: 'silent', ruleId: 'EXM-16', ruleVersion: 1, status: 'STALE DATA',
      reason: 'input pairPct is stale, as on 2026-06-29: 93 days before the review, beyond stale_valuation_days 92',
    });
  });

  test('a staleLimit the rule does not declare is refused at registration', () => {
    const undeclared = { ...withLimit, thresholds: ['overlap_pair_high_pct', 'overlap_pair_very_high_pct'] } as AnyRule;
    assert.throws(() => evaluateRules([undeclared], input40), /staleLimit stale_valuation_days is not among the rule's thresholds/);
  });
});
