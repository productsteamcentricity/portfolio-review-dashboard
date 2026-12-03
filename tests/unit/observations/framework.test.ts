// covers: I-34 D-030 REQ-043 M5a
// The observation framework (app/src/observations/framework.ts): the registry refuses a repeated id and a malformed
// rule; the runner gives one result per rule, never a silent skip: fired at and above the threshold, silent just below,
// "not evaluated" naming the missing input, out of mode, coverage-gated (rule bank §4 item 2), stale-marked, and an
// error for a rule that throws or returns a malformed finding. The example rule lives in tests/helpers only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, evaluateRules, ruleProblems } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { OBSERVATION_THRESHOLDS } from '../../../app/src/observations/thresholds.ts';
import { RULES, shippedRules } from '../../../app/src/observations/rules/index.ts';
import type { RuleResult } from '../../../app/src/model/observation.ts';
import { EXAMPLE_RULE, exampleInput, figure } from '../../helpers/observation-example-rule.ts';

const one = (metrics: Parameters<typeof exampleInput>[0], rule: AnyRule = EXAMPLE_RULE, mode: 'RO' | 'RB' = 'RO'): RuleResult => {
  const run = evaluateRules([rule], exampleInput(metrics, mode));
  assert.equal(run.results.length, 1);
  return run.results[0]!;
};

describe('the example rule against its threshold (overlap_pair_high_pct 35, D-030)', () => {
  test('at 35.00 it fires as watch, with its figure as evidence and the thresholds it read', () => {
    const r = one({ 'example.pairPct': figure(35) });
    assert.equal(r.kind, 'fired');
    if (r.kind !== 'fired') return;
    assert.equal(r.observations.length, 1);
    const o = r.observations[0]!;
    assert.equal(o.severity, 'watch');
    assert.deepEqual(o.evidence, [{ metric: 'example.pairPct', value: 35, unit: 'pct', source: 'src-a', asOf: '2026-09-30' }]);
    assert.deepEqual(o.thresholds, { version: 1, values: { overlap_pair_high_pct: 35, overlap_pair_very_high_pct: 50 } });
    assert.equal(o.id, `EXM-01@1:family:${o.fingerprint}`);
    assert.match(o.fingerprint, /^fp1_[0-9a-f]{16}$/);
    assert.deepEqual(o.dataQuality, { status: 'OK', notes: ['optional input pairLabel not used: example.pairLabel is not in the review (NOT AVAILABLE IN SUPPLIED DATA)'] });
    assert.deepEqual([o.section, o.driver, o.swot, o.mode, o.affectedShare], ['construction', 'risk', ['W'], 'RO', 0.1]);
  });

  test('just below, at 34.99, it is silent and says why', () => {
    assert.deepEqual(one({ 'example.pairPct': figure(34.99) }),
      { kind: 'silent', ruleId: 'EXM-01', ruleVersion: 1, status: 'OK', reason: 'trigger not met' });
  });

  test('just above, at 35.01, it fires; at 50 it is attention', () => {
    const above = one({ 'example.pairPct': figure(35.01) });
    assert.equal(above.kind === 'fired' && above.observations[0]!.severity, 'watch');
    const high = one({ 'example.pairPct': figure(50) });
    assert.equal(high.kind === 'fired' && high.observations[0]!.severity, 'attention');
  });

  test('with its input absent it is not evaluated, naming the input; never a guessed figure', () => {
    const r = one({});
    assert.deepEqual(r, {
      kind: 'not-evaluated', ruleId: 'EXM-01', ruleVersion: 1,
      missing: [{ key: 'pairPct', path: 'example.pairPct', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'example.pairPct is not in the review' }],
      reason: 'not evaluated: missing input pairPct (example.pairPct: NOT AVAILABLE IN SUPPLIED DATA)',
    });
  });

  test('a MissingValue keeps its own status; a value of the wrong shape is refused as invalid', () => {
    const r = one({ 'example.pairPct': { kind: 'missing', status: 'NOT DISCLOSED', reason: 'the source withholds it' } });
    assert.equal(r.kind, 'not-evaluated');
    assert.equal(r.kind === 'not-evaluated' && r.missing[0]!.status, 'NOT DISCLOSED');
    const bad = one({ 'example.pairPct': figure('35') });
    assert.equal(bad.kind === 'not-evaluated' && bad.missing[0]!.status, 'INVALID SOURCE DATA');
    const nan = one({ 'example.pairPct': figure(Number.NaN) });
    assert.equal(nan.kind, 'not-evaluated');
  });

  test('an optional input, when present, is used: it names the subject and adds evidence', () => {
    const r = one({ 'example.pairPct': figure(40), 'example.pairLabel': figure('Fund A and Fund B') });
    assert.equal(r.kind, 'fired');
    if (r.kind !== 'fired') return;
    assert.equal(r.observations[0]!.subject, 'Fund A and Fund B');
    assert.equal(r.observations[0]!.evidence.length, 2);
    assert.deepEqual(r.observations[0]!.dataQuality.notes, []);
  });
});

describe('coverage, staleness and mode', () => {
  test('coverage below coverage_qualify (0.80) qualifies; below coverage_silent (0.50) silences; 0.80 itself is whole', () => {
    const q = one({ 'example.pairPct': figure(40, { coverage: 0.7 }) });
    assert.equal(q.kind === 'fired' && q.observations[0]!.dataQuality.status, 'PARTIAL COVERAGE');
    assert.equal(q.kind === 'fired' && q.observations[0]!.evidence[0]!.coverage, 0.7);
    assert.equal(one({ 'example.pairPct': figure(40, { coverage: 0.8 }) }).kind === 'fired', true);
    const full = one({ 'example.pairPct': figure(40, { coverage: 0.8 }) });
    assert.equal(full.kind === 'fired' && full.observations[0]!.dataQuality.status, 'OK');
    const s = one({ 'example.pairPct': figure(40, { coverage: 0.4 }) });
    assert.deepEqual(s, { kind: 'silent', ruleId: 'EXM-01', ruleVersion: 1, status: 'PARTIAL COVERAGE', reason: 'coverage of pairPct is 0.4, below coverage_silent 0.5' });
    const edge = one({ 'example.pairPct': figure(40, { coverage: 0.5 }) });
    assert.equal(edge.kind, 'fired');
  });

  test('a stale input marks the observation STALE DATA and dates its evidence by the stale date', () => {
    const r = one({ 'example.pairPct': figure(40, { stale: { asOf: '2026-03-31' } }) });
    assert.equal(r.kind, 'fired');
    if (r.kind !== 'fired') return;
    assert.equal(r.observations[0]!.dataQuality.status, 'STALE DATA');
    assert.equal(r.observations[0]!.evidence[0]!.asOf, '2026-03-31');
  });

  test('a rule outside the run\'s mode is reported, not dropped', () => {
    const rbOnly = { ...EXAMPLE_RULE, id: 'EXM-02', modes: ['RB'] as const };
    const r = one({ 'example.pairPct': figure(40) }, rbOnly, 'RO');
    assert.deepEqual(r, { kind: 'out-of-mode', ruleId: 'EXM-02', ruleVersion: 1, reason: 'the rule runs in RB, the run is RO' });
    assert.equal(one({ 'example.pairPct': figure(40) }, rbOnly, 'RB').kind, 'fired');
  });
});

describe('errors and the registry', () => {
  test('a rule that throws, or returns a malformed or repeated finding, is an error result; the others still run', () => {
    const throws: AnyRule = { ...EXAMPLE_RULE, id: 'EXM-03', evaluate: () => { throw new Error('boom'); } };
    const noEvidence: AnyRule = { ...EXAMPLE_RULE, id: 'EXM-04', evaluate: () => [{ severity: 'watch', evidence: [], affectedShare: 0 }] };
    const badShare: AnyRule = { ...EXAMPLE_RULE, id: 'EXM-05', evaluate: (c) => [{ severity: 'watch', evidence: [c.evidence('pairPct')], affectedShare: 2 }] };
    const twice: AnyRule = { ...EXAMPLE_RULE, id: 'EXM-06', evaluate: (c) => [1, 2].map(() => ({ severity: 'watch', evidence: [c.evidence('pairPct')], affectedShare: 0.1 })) };
    const infinite: AnyRule = { ...EXAMPLE_RULE, id: 'EXM-07', evaluate: (c) => [{ severity: 'watch', evidence: [c.derived('x', Infinity, 'pct')], affectedShare: 0.1 }] };
    const run = evaluateRules([throws, noEvidence, badShare, twice, infinite, EXAMPLE_RULE], exampleInput({ 'example.pairPct': figure(40) }));
    // A repeated finding is refused by name and the first one stands (W-15: one bad finding no longer voids the rest).
    assert.deepEqual(run.results.map((r) => r.kind), ['error', 'error', 'error', 'fired', 'error', 'fired']);
    assert.match((run.results[0] as { reason: string }).reason, /boom/);
    const twiceR = run.results[3]!;
    assert.equal(twiceR.kind === 'fired' && twiceR.observations.length, 1);
    assert.match(String(twiceR.kind === 'fired' && twiceR.problems), /finding 2: has the same evidence and subject/);
    assert.equal(run.thresholdsVersion, 1);
  });

  test('a rule reads only the thresholds it declares', () => {
    let seen: string[] = [];
    const peek: AnyRule = { ...EXAMPLE_RULE, id: 'EXM-08', evaluate: (c) => { seen = Object.keys(c.t); return []; } };
    one({ 'example.pairPct': figure(40) }, peek);
    assert.deepEqual(seen.sort(), ['overlap_pair_high_pct', 'overlap_pair_very_high_pct']);
  });

  test('the registry refuses a repeated id and keeps registration order', () => {
    const reg = createRegistry([EXAMPLE_RULE]);
    assert.throws(() => reg.register({ ...EXAMPLE_RULE }), /EXM-01 is already registered/);
    assert.throws(() => createRegistry([EXAMPLE_RULE, EXAMPLE_RULE]), /already registered/);
    reg.register({ ...EXAMPLE_RULE, id: 'EXM-09' });
    assert.deepEqual(reg.list().map((r) => r.id), ['EXM-01', 'EXM-09']);
    assert.equal(reg.get('EXM-09')?.id, 'EXM-09');
  });

  test('the registry refuses a malformed rule, naming each problem', () => {
    const bad = { ...EXAMPLE_RULE, id: 'exm1', version: 0, modes: [], swot: ['S', 'W', 'O'], thresholds: ['no_such_key'], inputs: {} } as unknown as AnyRule;
    assert.deepEqual(ruleProblems(bad), [
      'id exm1 is not of the form ABC-01', 'version must be a positive integer', 'modes must be RO and/or RB',
      'swot: at most two distinct quadrants of S, W, O, T', 'unknown threshold no_such_key', 'a rule reads at least one input',
    ]);
    assert.throws(() => createRegistry([bad]), /rule exm1: id exm1/);
    assert.deepEqual(ruleProblems(EXAMPLE_RULE), []);
  });

  test('the shipped registry builds; on an empty input every shipped rule is not evaluated, none silent', () => {
    assert.deepEqual(shippedRules().list().map((r) => r.id), RULES.map((r) => r.id));
    assert.ok(evaluateRules(shippedRules(), exampleInput({})).results.every((r) => r.kind === 'not-evaluated'));
    assert.equal(OBSERVATION_THRESHOLDS.version, 1);
  });
});
