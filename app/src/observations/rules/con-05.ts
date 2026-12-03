// CON-05 Top-10 dilution with a long tail (rule bank docs/new-build/observation-rule-bank.md:396-398):
//   line 397 "Trigger: top 10 at most `top10_low_pct` and DIV-01 fired."
//   line 398 "Text: "The top 10 underlying stocks are only {top10_pct} of equity, with {tail_n} stocks under 1%, so the
//            real risk is not concentration but fragmentation: no single idea is large enough to lift the result.""
// Driver return, SWOT W (§6.10, line 591).
// UNREGISTERED (rules/unregistered.ts): `lookthrough.equity.top10Pct` and `.tailUnder1Pct` (§2: the count of stocks
// under 1%) are produced by no engine yet, and DIV-01 is not built. The framework runs each rule on the metrics alone,
// so "DIV-01 fired" is read from a NEW metric path, `observations.DIV-01.fired` (true or false), which whoever runs the
// rules in two passes must fill (a contract request; the bank does not say how one rule reads another's outcome).
// Figures read, never computed. Coverage (§4 item 2): both look-through inputs gate; below `coverage_qualify` the clause
// "across the {coverage_pct} of the equity holdings with look-through data" follows "of equity" (placement: default
// awaiting the owner), {coverage_pct} the lowest coverage of the two.
// Default awaiting the owner: severity 'attention'; affected share = the equity outside the top 10, (100 - top10) / 100
// (materiality only, never printed).

import { defineRule, isNumber } from '../framework.ts';
import { COVERAGE_BASE_EQUITY, coverageClause, fmtPct, isCount } from './shared.ts';

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

export const CON_05 = defineRule({
  id: 'CON-05',
  version: 1,
  family: 'concentration',
  modes: ['RO', 'RB'],
  section: 'concentration',
  driver: 'return',
  swot: ['W'],
  inputs: {
    top10Pct: { path: 'lookthrough.equity.top10Pct', is: isNumber, coverageGate: true },
    tailN: { path: 'lookthrough.equity.tailUnder1Pct', is: isCount, coverageGate: true },
    div01Fired: { path: 'observations.DIV-01.fired', is: isBool },
  },
  thresholds: ['top10_low_pct', 'coverage_qualify'],
  templates: {
    RO: {
      diagnosis: 'The top 10 underlying stocks are only {top10_pct} of equity{coverage_clause}, with {tail_n} stocks under 1%, so the real risk is not concentration but fragmentation: no single idea is large enough to lift the result.',
      evidence: '',
      implication: '',
    },
  },
  evaluate(ctx) {
    const { top10_low_pct: lowBar, coverage_qualify: qualify } = ctx.t;
    const top10 = ctx.values.top10Pct;
    if (!(top10 <= lowBar && ctx.values.div01Fired === true)) return [];
    return [{
      severity: 'attention' as const,
      affectedShare: Math.min(1, Math.max(0, (100 - top10) / 100)),
      evidence: [ctx.evidence('top10Pct'), ctx.evidence('tailN', { unit: 'count' })],
      fills: {
        top10_pct: fmtPct(top10),
        tail_n: String(ctx.values.tailN),
        coverage_clause: coverageClause(ctx.lowestCoverage('top10Pct', 'tailN'), qualify, COVERAGE_BASE_EQUITY),
      },
    }];
  },
});
