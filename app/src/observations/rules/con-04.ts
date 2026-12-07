// CON-04 Top-10 stock concentration (rule bank docs/new-build/observation-rule-bank.md:391-394):
//   line 392 "Trigger: top 10 at least `top10_high_pct` of equity, or one stock at least `single_stock_pct`; when the
//            look-through lists fewer than 10 stocks, the top N at least `top_n_small_list_pct` (the legacy rule)."
//   line 393 "Text: "The top 10 holdings are {top10_pct} of the equity portfolio, so a few companies drive the result.""
//   line 394 "T pointer when one stock is at least `single_stock_pct`: "{stock} at {pct} of equity: a fall in one
//            company would move the portfolio.""
// Driver risk, SWOT W then T (§6.10); T only with a stock at or above `single_stock_pct` (line 394).
// Figures read, never computed: `lookthrough.equity.top10Pct` (§2: the top 10 component lines' share of equity
// exposure, or of all of them when fewer than 10 are listed), `.positions.unique` (the number of companies) and the
// company lines (the largest component line is the single stock; a 'not-itemised' or 'folded' line is never a stock).
// Coverage (§4 item 2): the figures are gated on their coverage; below `coverage_qualify` the text says
// "across the {coverage_pct} of the equity holdings with look-through data", {coverage_pct} the lowest coverage of the
// three inputs (review V-21 R3); below `coverage_silent` the rule is silent.
// Only the single-stock test fired: the text is withheld (V-21 R1), the T pointer is the bank's for this case.
// Wording: default awaiting the owner for fewer than 10 listed stocks: "The top {top_n} holdings" (top_n = the count of
// the companies ranked: W-38b, a short line is never one of the top N).
// W-75 item 6: with fewer than two companies ranked, "The top 1 holdings are ..., so a few companies drive the result" is not
// true: the diagnosis is withheld (compose.ts WITHHELD_FILL, "wording awaiting the owner"; default awaiting the owner, owner
// question: the wording for one company).
// Default awaiting the owner: severity 'attention'; affected share = the top-N share of equity.

import { defineRule, isNumber } from '../framework.ts';
import { WITHHELD_FILL } from '../compose.ts';
import { COVERAGE_BASE_EQUITY, componentsByShare, coverageClause, fmtPct, isSeriesLines } from './shared.ts';

const TOP_N = 10;

export const CON_04 = defineRule({
  id: 'CON-04',
  version: 1,
  family: 'concentration',
  modes: ['RO', 'RB'],
  section: 'concentration',
  driver: 'risk',
  swot: ['W', 'T'],
  legacy: ['L-W1', 'L-W3', 'L-T1'],
  inputs: {
    top10Pct: { path: 'lookthrough.equity.top10Pct', is: isNumber, coverageGate: true },
    unique: { path: 'lookthrough.equity.positions.unique', is: isNumber, coverageGate: true },
    companies: { path: 'lookthrough.equity.companies', is: isSeriesLines, coverageGate: true },
  },
  thresholds: ['top10_high_pct', 'single_stock_pct', 'top_n_small_list_pct', 'coverage_qualify'],
  templates: {
    RO: {
      diagnosis: 'The top {top_n} holdings are {top10_pct} of the equity portfolio{coverage_clause}, so a few companies drive the result.',
      evidence: '',
      implication: '',
    },
  },
  pointerTemplates: {
    T: '{stock} at {stock_pct} of equity: a fall in one company would move the portfolio.',
  },
  evaluate(ctx) {
    const { top10_high_pct: highBar, single_stock_pct: stockBar, top_n_small_list_pct: smallBar, coverage_qualify: qualify } = ctx.t;
    const top10 = ctx.values.top10Pct;
    const unique = ctx.values.unique;
    // W-38b (review V-34 F2): the top N counts the companies the engine ranks; a company line it never ranks (a short
    // line, a line that names no company) is in `unique` and never one of the top N (a default awaiting the owner). The
    // engine's top10Pct sums the same set (TopShare.n).
    const ranked = componentsByShare(ctx.values.companies, 'company');
    const rankedCount = unique - (ctx.values.companies.filter((l) => l.kind === 'component').length - ranked.length);
    const fewer = rankedCount < TOP_N;
    const topHit = top10 >= (fewer ? smallBar : highBar);
    const largest = ranked[0];
    const stockHit = largest !== undefined && largest.pct >= stockBar;
    if (!topHit && !stockHit) return [];
    const evidence = [ctx.evidence('top10Pct'), ctx.evidence('unique', { unit: 'count' })];
    if (stockHit) evidence.push(ctx.evidence('companies', { metric: `lookthrough.equity.companies[${largest.key}].pct`, value: largest.pct, unit: 'pct' }));
    return [{
      severity: 'attention' as const,
      affectedShare: Math.min(1, Math.max(0, top10 / 100)),
      swot: stockHit ? ['W', 'T'] as const : ['W'] as const,
      evidence,
      // When only the single-stock test fires, the top-N sentence would state a figure under its own bar as the cause
      // (review V-21 R1; line 394 gives this case the T pointer only): {top10_pct} is left unfilled, so the composition
      // withholds the text ("gate failed") and the evidence stands, as CON-06 does for its single-sector case.
      fills: {
        top_n: fewer ? String(rankedCount) : String(TOP_N),
        ...(topHit ? { top10_pct: fmtPct(top10) } : {}),
        coverage_clause: coverageClause(ctx.lowestCoverage('top10Pct', 'unique', 'companies'), qualify, COVERAGE_BASE_EQUITY),
        ...(stockHit ? { stock: largest.label, stock_pct: fmtPct(largest.pct) } : {}),
        ...(fewer && rankedCount < 2 ? { [WITHHELD_FILL]: 'diagnosis' } : {}),
      },
    }];
  },
});
