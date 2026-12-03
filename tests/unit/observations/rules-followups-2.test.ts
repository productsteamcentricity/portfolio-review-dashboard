// covers: I-34 M5b D-030
// The V-21 review's follow-ups to rules batch 1 (each written failing first):
//   R1 CON-04: when only the single-stock test fires, the top-10 sentence would print a figure that contradicts it: the
//      text is withheld, as CON-06 does for its single-sector case;
//   R4 the framework refuses an EMPTY observation (every part of the text fills to nothing) as a problem of that rule;
//   R3 the coverage clause takes the lowest coverage of every look-through input the rule reads, not one input's.
// Synthetic figures only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { defineRule, evaluateRules, isNumber } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { CON_04 } from '../../../app/src/observations/rules/con-04.ts';
import { CON_06 } from '../../../app/src/observations/rules/con-06.ts';
import type { ObservationInput, ObservationMode } from '../../../app/src/model/observation.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { figure } from '../../helpers/observation-example-rule.ts';

type Metrics = Record<string, Value<unknown>>;
const input = (metrics: Metrics, mode: ObservationMode = 'RO'): ObservationInput => ({ scopeKey: 'family', mode, asOf: '2026-09-30', metrics });
const composed = (rule: AnyRule, metrics: Metrics) => composeRun(evaluateRules([rule], input(metrics)), [rule]);
const lines = (...ls: Array<[string, number]>) => ls.map(([label, pct]) => ({ key: `k:${label}`, label, pct, kind: 'component' }));

describe('R1 CON-04: single stock alone', () => {
  const m = (top10: number, stock: number): Metrics => ({
    'lookthrough.equity.top10Pct': figure(top10),
    'lookthrough.equity.positions.unique': figure(50),
    'lookthrough.equity.companies': figure(lines(['Stock A', stock], ['Stock B', 4])),
  });

  test('top 10 at 30 and one stock at 10: the top-10 sentence is withheld, the evidence stands', () => {
    const c = composed(CON_04, m(30, 10));
    assert.deepEqual(c.shown, []);
    assert.equal(c.suppressed.length, 1);
    assert.match(c.suppressed[0]!.suppressedReason!, /^gate failed/);
    assert.deepEqual(c.suppressed[0]!.observation.evidence.map((e) => e.value), [30, 50, 10]);
  });

  test('both tests fire: the sentence and the T pointer print as before', () => {
    const c = composed(CON_04, m(60, 10));
    assert.equal(c.shown[0]!.text?.full, 'The top 10 holdings are 60.00% of the equity portfolio, so a few companies drive the result.');
    assert.equal(c.swot.T.pointers[0]!.text, 'Stock A at 10.00% of equity: a fall in one company would move the portfolio.');
  });
});

describe('R4 the framework refuses an empty observation', () => {
  const EMPTY = defineRule({
    id: 'EMP-01', version: 1, family: 'test', modes: ['RO', 'RB'], section: 'construction', driver: 'risk', swot: [],
    inputs: { x: { path: 'test.x', is: isNumber } },
    thresholds: [],
    templates: { RO: { diagnosis: '{a}', evidence: '', implication: '' } },
    evaluate(ctx) {
      const x = ctx.values.x;
      const one = (a: string, n: number) => ({ severity: 'watch' as const, affectedShare: 0.1, subject: `s${n}`, evidence: [ctx.evidence('x')], fills: { a } });
      return x > 1 ? [one('', 1), one('Some text.', 2)] : [one('  ', 1)];
    },
  });

  test('the only finding fills to nothing: the rule is an error naming the empty text', () => {
    const r = evaluateRules([EMPTY], input({ 'test.x': figure(1) })).results[0]!;
    assert.equal(r.kind, 'error');
    assert.match(r.kind === 'error' ? r.reason : '', /finding 1: the RO text is empty/);
  });

  test('one empty finding among valid ones: a problem of the rule, the valid finding stands', () => {
    const r = evaluateRules([EMPTY], input({ 'test.x': figure(2) })).results[0]!;
    assert.equal(r.kind, 'fired');
    if (r.kind !== 'fired') return;
    assert.deepEqual(r.observations.map((o) => o.subject), ['s2']);
    assert.deepEqual(r.problems, ['finding 1: the RO text is empty: every part fills to nothing']);
    const c = composeRun(evaluateRules([EMPTY], input({ 'test.x': figure(2) })), [EMPTY]);
    assert.deepEqual(c.problems, [{ ruleId: 'EMP-01', problem: 'finding 1: the RO text is empty: every part fills to nothing' }]);
  });

  test('a placeholder left unfilled is not empty: it stays the composition\'s "gate failed"', () => {
    const GATE = { ...EMPTY, id: 'EMP-02', evaluate: (ctx: Parameters<typeof EMPTY.evaluate>[0]) => [{ severity: 'watch' as const, affectedShare: 0.1, evidence: [ctx.evidence('x')], fills: {} }] };
    const c = composeRun(evaluateRules([GATE], input({ 'test.x': figure(1) })), [GATE]);
    assert.match(c.suppressed[0]!.suppressedReason!, /gate failed/);
  });
});

describe('R3 the coverage clause takes the lowest coverage of the inputs read', () => {
  test('CON-04: top 10 at 0.95 and the company lines at 0.60 give the 60.00% clause', () => {
    const c = composed(CON_04, {
      'lookthrough.equity.top10Pct': figure(62, { coverage: 0.95 }),
      'lookthrough.equity.positions.unique': figure(120),
      'lookthrough.equity.companies': figure(lines(['Stock A', 5]), { coverage: 0.6 }),
    });
    assert.equal(c.shown[0]!.text?.full, 'The top 10 holdings are 62.00% of the equity portfolio across the 60.00% of the equity '
      + 'holdings with look-through data, so a few companies drive the result.');
    assert.equal(c.shown[0]!.observation.dataQuality.status, 'PARTIAL COVERAGE');
  });

  test('CON-04: the positions count at 0.70 (lowest) gives the 70.00% clause', () => {
    const c = composed(CON_04, {
      'lookthrough.equity.top10Pct': figure(62, { coverage: 0.95 }),
      'lookthrough.equity.positions.unique': figure(120, { coverage: 0.7 }),
      'lookthrough.equity.companies': figure(lines(['Stock A', 5]), { coverage: 0.9 }),
    });
    assert.match(c.shown[0]!.text!.full, /across the 70\.00% of the equity holdings/);
  });

  test('CON-06: the sector lines at 0.60 and the top-two share at 0.95 give the 60.00% clause', () => {
    const c = composed(CON_06, {
      'lookthrough.equity.sectors': figure(lines(['Sector A', 25], ['Sector B', 20]), { coverage: 0.6 }),
      'lookthrough.equity.sectorTop2Pct': figure(45, { coverage: 0.95 }),
      'lookthrough.equity.sectorTop3Pct': figure(50, { coverage: 0.95 }),
    });
    assert.equal(c.shown[0]!.text?.full, 'Sector A at 25.00% and Sector B at 20.00% together make 45.00% across the 60.00% of the '
      + 'equity holdings with look-through data, so the portfolio effectively operates as a 2-sector portfolio.');
  });
});
