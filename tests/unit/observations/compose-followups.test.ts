// covers: I-34 M5b
// The V-11 review's follow-ups on the composition (F1, F2) and the framework's stale date (F6), each a known answer:
//   F1 materiality 0.7 x 0.8 x 100 and 0.56 x 1.0 x 100 are both 56 (§4 item 4); unrounded, float noise ordered them.
//   F2 the Composition carries the run's problems and the rules that ended in error, silent or not evaluated.
//   F6 a stale date that is not a calendar date (2026-13-45) is an error for that rule, never a date rolled forward.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { daysBetween, defineRule, evaluateRules, isNumber } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { composeRun, materialityOf } from '../../../app/src/observations/compose.ts';
import type { ObservationSection, ObservationSeverity } from '../../../app/src/model/observation.ts';
import { EXAMPLE_RULE, exampleInput, figure } from '../../helpers/observation-example-rule.ts';

const one = (id: string, section: ObservationSection, severity: ObservationSeverity, share: number): AnyRule => defineRule({
  id, version: 1, family: id.split('-')[0]!, modes: ['RO'], section, driver: 'risk', swot: [],
  inputs: { x: { path: 'example.pairPct', is: isNumber } }, thresholds: [],
  templates: { RO: { diagnosis: 'Finding {label}.', evidence: 'It rests on {label},', implication: 'so it matters.' } },
  evaluate: (c) => [{ severity, affectedShare: share, subject: id, evidence: [c.evidence('x')], fills: { label: id } }],
});

describe('F1: materiality ties are decided by section, not by floating-point noise', () => {
  test('0.7 attention and 0.56 action are both 56; construction comes before performance', () => {
    assert.equal(materialityOf({ affectedShare: 0.7, severity: 'attention' }), 56);
    assert.equal(materialityOf({ affectedShare: 0.56, severity: 'action' }), 56);
    // The performance rule is registered first, so only the section order can put construction first.
    const rules = [one('PERF-01', 'performance', 'action', 0.56), one('DIV-01', 'construction', 'attention', 0.7)];
    const c = composeRun(evaluateRules(rules, exampleInput({ 'example.pairPct': figure(40) })), rules);
    assert.deepEqual(c.shown.map((x) => x.observation.ruleId), ['DIV-01', 'PERF-01']);
    assert.deepEqual(c.shown.map((x) => x.materiality), [56, 56]);
  });
});

describe('F2: the Composition keeps what did not fire and what was refused', () => {
  test('problems, error, silent and not-evaluated results are carried; out-of-mode and fired are not listed', () => {
    const twice = defineRule({
      ...one('DIV-02', 'construction', 'watch', 0.1),
      evaluate: (c) => [0, 1].map(() => ({ severity: 'watch' as const, affectedShare: 0.1, evidence: [c.evidence('x')], fills: { label: 'a' } })),
    });
    const throws = defineRule({ ...one('DIV-05', 'construction', 'watch', 0.1), evaluate: () => { throw new Error('boom'); } });
    const quiet = defineRule({ ...one('DIV-06', 'working', 'positive', 0.1), evaluate: () => [] });
    const absent = defineRule({ ...one('DIV-07', 'construction', 'watch', 0.1), inputs: { y: { path: 'not.there', is: isNumber } } });
    const rbOnly = defineRule({ ...one('REB-01', 'rebalancing', 'watch', 0.1), modes: ['RB'] });
    const rules = [twice, throws, quiet, absent, rbOnly];
    const c = composeRun(evaluateRules(rules, exampleInput({ 'example.pairPct': figure(40) })), rules);
    assert.deepEqual(c.problems, [{ ruleId: 'DIV-02', problem: 'finding 2: has the same evidence and subject as an earlier finding, so the same id' }]);
    assert.deepEqual(c.notFired.map((r) => [r.ruleId, r.kind]), [['DIV-05', 'error'], ['DIV-06', 'silent'], ['DIV-07', 'not-evaluated']]);
    assert.equal(c.shown.length, 1);
  });
});

describe('F6: a stale date that is not a date is refused', () => {
  test('daysBetween refuses a month 13 or a day 45, and 30 February', () => {
    assert.equal(daysBetween('2026-13-45', '2026-09-30'), null);
    assert.equal(daysBetween('2026-02-30', '2026-09-30'), null);
    assert.equal(daysBetween('2026-06-30', '2026-09-30'), 92);
    assert.equal(daysBetween('2024-02-29', '2024-03-01'), 1);
  });

  test('the rule is an error naming the date, not fired as STALE DATA', () => {
    const withLimit: AnyRule = {
      ...EXAMPLE_RULE, id: 'EXM-17',
      inputs: { pairPct: { path: 'example.pairPct', is: isNumber, staleLimit: 'stale_valuation_days' } },
      thresholds: ['overlap_pair_high_pct', 'overlap_pair_very_high_pct', 'stale_valuation_days'],
    };
    const r = evaluateRules([withLimit], exampleInput({ 'example.pairPct': figure(40, { stale: { asOf: '2026-13-45' } }) })).results[0]!;
    assert.deepEqual(r, {
      kind: 'error', ruleId: 'EXM-17', ruleVersion: 1,
      reason: 'input pairPct: stale date 2026-13-45 or review date 2026-09-30 is not an ISO date',
    });
  });
});
