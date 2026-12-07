// PERF-10 Direct equity against managed sleeves (rule bank docs/new-build/observation-rule-bank.md §6.5; D-023):
//   "Trigger: direct equity at least `direct_equity_min_pct` of equity and behind the MF book by at least
//    `direct_vs_mf_gap_pp`."
//   "Text: "Direct equity is what is holding the portfolio back: the direct book shows {de_ret} against {mf_ret} for the
//    mutual fund book, pulling blended equity to {eq_ret}.""
//   "Inputs (D-023): `de_ret` is `de.portfolio.r3y` ... and `mf_ret` is `perf.portfolio.r3y` ...; both on the same tenor
//    and as-on date, else the rule stays silent. Gate: each side's coverage at least `coverage_qualify`, else the
//    sentence carries the coverage qualifier."
// Driver return, SWOT W (§6.10).
// Figures read, never computed: `de.portfolio.r3y` (E-148), `perf.portfolio.r3y` (E-147), each dated by the adapter
// (a figure with no as-on date is missing, so the rule is "not evaluated": never assumed of the same month), and
// `de.shareOfEquity` (engine/returns/quants.ts). Same as-on: the two figures' as-on MONTHS (ISO year and month, free of
// time zone) must be equal, else the rule is silent. Coverage (§4 item 2, the framework): below `coverage_silent` on
// either side the rule is silent with PARTIAL COVERAGE; below `coverage_qualify` the sentence carries {coverage_clause}.
// The gap is the MF figure minus the direct figure, compared at 9 decimals.
// Defaults awaiting the owner: {eq_ret} has no engine (a blended equity return of direct equity and equity funds is not
// produced): the clause ", pulling blended equity to {eq_ret}" is an optional clause (§4 item 1), dropped while
// `perf.equity.blended.r3y` is not in the review; the coverage qualifier's wording; severity 'attention'; affected
// share = direct equity's share of equity.

import { defineRule, isNumber } from '../framework.ts';
import { fmtPct } from './shared.ts';
import { displayRounded } from '../../views/format.ts';
import { DEFAULT_DECIMALS } from '../../config/formats.ts';

/** A signed return for the text: rounded with its sign kept first, so a figure that rounds to zero prints "0.00%", never
 * "-0.00%" (W-53d, review V-50c B1; fmtPct alone signs by the unrounded figure). */
const retText = (v: number): string => fmtPct(displayRounded(v, DEFAULT_DECIMALS));

const at9 = (x: number): number => Math.round(x * 1e9) / 1e9;

export const PERF_10 = defineRule({
  id: 'PERF-10',
  version: 1,
  family: 'performance',
  modes: ['RO', 'RB'],
  section: 'performance',
  driver: 'return',
  swot: ['W'],
  inputs: {
    de: { path: 'de.portfolio.r3y', is: isNumber, coverageGate: true },
    mf: { path: 'perf.portfolio.r3y', is: isNumber, coverageGate: true },
    deShare: { path: 'de.shareOfEquity', is: isNumber },
    eq: { path: 'perf.equity.blended.r3y', is: isNumber, optional: true },
  },
  thresholds: ['direct_equity_min_pct', 'direct_vs_mf_gap_pp', 'coverage_qualify'],
  templates: {
    RO: {
      diagnosis: 'Direct equity is what is holding the portfolio back: the direct book shows {de_ret} against {mf_ret} for the mutual fund book{coverage_clause}{eq_clause}.',
      evidence: '',
      implication: '',
    },
  },
  evaluate(ctx) {
    const { direct_equity_min_pct: minPct, direct_vs_mf_gap_pp: gapBar, coverage_qualify: qualify } = ctx.t;
    const { de, mf, deShare, eq } = ctx.values;
    const deEv = ctx.evidence('de');
    const mfEv = ctx.evidence('mf');
    if (deEv.asOf.slice(0, 7) !== mfEv.asOf.slice(0, 7)) return [];
    // W-75b: the gap is taken between the two returns AS PRINTED ({de_ret}, {mf_ret}), so "holding the portfolio back" is judged on
    // what the sentence shows (default awaiting the owner, as PERF-06); the share of equity is a trigger only (not printed)
    if (deShare < minPct || at9(displayRounded(mf, DEFAULT_DECIMALS) - displayRounded(de, DEFAULT_DECIMALS)) < gapBar) return [];
    const deCov = deEv.coverage ?? 1;
    const mfCov = mfEv.coverage ?? 1;
    const coverageClause = deCov < qualify || mfCov < qualify
      ? ` (return data covers ${fmtPct(deCov * 100)} of the direct equity value and ${fmtPct(mfCov * 100)} of the mutual fund value)`
      : '';
    return [{
      severity: 'attention' as const,
      affectedShare: Math.min(1, Math.max(0, deShare / 100)),
      evidence: [deEv, mfEv, ctx.evidence('deShare', { unit: 'pct' })],
      fills: {
        de_ret: retText(de),
        mf_ret: retText(mf),
        coverage_clause: coverageClause,
        eq_clause: eq === undefined ? '' : `, pulling blended equity to ${retText(eq)}`,
      },
    }];
  },
});
