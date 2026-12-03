// A trivial example rule for the observation framework's tests only; it is not a rule of the rule bank and is never
// registered by app/src/observations/rules/index.ts. It reads one figure, the overlap of a fund pair, against the
// approved pair thresholds (D-030): watch from overlap_pair_high_pct, attention from overlap_pair_very_high_pct.

import { defineRule, isNumber, isString } from '../../app/src/observations/framework.ts';
import type { ObservationInput } from '../../app/src/model/observation.ts';
import type { Value } from '../../app/src/model/value.ts';

export const EXAMPLE_RULE = defineRule({
  id: 'EXM-01',
  version: 1,
  family: 'example',
  modes: ['RO', 'RB'],
  section: 'construction',
  driver: 'risk',
  swot: ['W'],
  inputs: {
    pairPct: { path: 'example.pairPct', is: isNumber, coverageGate: true },
    pairLabel: { path: 'example.pairLabel', is: isString, optional: true },
  },
  thresholds: ['overlap_pair_high_pct', 'overlap_pair_very_high_pct'],
  evaluate(ctx) {
    const pct: number = ctx.values.pairPct;
    const label: string | undefined = ctx.values.pairLabel;
    if (pct < ctx.t.overlap_pair_high_pct) return [];
    const evidence = [ctx.evidence('pairPct')];
    if (label !== undefined) evidence.push(ctx.evidence('pairLabel', { unit: 'label' }));
    return [{
      severity: pct >= ctx.t.overlap_pair_very_high_pct ? 'attention' : 'watch',
      evidence,
      affectedShare: 0.1,
      ...(label !== undefined ? { subject: label } : {}),
    }];
  },
});

/** An input holding the given metrics, in Review Only for the family scope. */
export function exampleInput(metrics: Record<string, Value<unknown>>, mode: 'RO' | 'RB' = 'RO'): ObservationInput {
  return { scopeKey: 'family', mode, asOf: '2026-09-30', metrics };
}

/** A present figure with one source and a date. */
export function figure<T>(v: T, extra: { coverage?: number; stale?: { asOf: string } } = {}): Value<T> {
  return { kind: 'value', v, unit: typeof v === 'number' ? 'pct' : 'label', prov: { sources: ['src-a'], method: 'test', asOf: '2026-09-30' }, ...extra };
}
