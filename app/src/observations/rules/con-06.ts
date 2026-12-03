// CON-06 Sector concentration (rule bank docs/new-build/observation-rule-bank.md:400-402):
//   line 401 "Trigger: top three at least `top3_sector_pct`, top two at least `top2_sector_pct`, or one sector at least
//            `single_sector_pct`."
//   line 402 "Text: "{s1} at {p1} and {s2} at {p2} together make {p12}{and_s3}, so the portfolio effectively operates
//            as a {n}-sector portfolio{by_construction}." "by construction" when sectoral funds are at least half of
//            that exposure. Never applies the debt sub-2% rule."
// Driver risk, SWOT W then T (§6.10). Figures read, never computed: the sector lines of the equity look-through (only
// 'component' lines are sectors) and the engine's top-two and top-three shares (`lookthrough.equity.sectorTop2Pct`,
// `.sectorTop3Pct`: new metric paths, beside §2's `lookthrough.equity.sectors[]`). Equity sectors are never folded
// under 2% (the debt rule), so no line here is a fold of small sectors.
// W-38b (review V-34 B1): the sectors named are those the engine ranks (componentsByShare): the source's catch-all sectors
// ("Others", "Miscellaneous", "Sector not given by the source") are never named as one of the largest (a default awaiting
// the owner), so the sentence never counts one as a sector of an "n-sector portfolio".
// Coverage (§4 item 2): gated on the sectors' coverage; below `coverage_qualify` the clause "across the
// {coverage_pct} of the equity holdings with look-through data" follows {p12}, {coverage_pct} the lowest coverage of
// the three inputs (review V-21 R3).
// Wording: default awaiting the owner for {and_s3} (the bank names it, does not word it):
//   ", and with {s3} at {p3} the top three make {p123}" when the top-three test fires and the top-two test does not;
//   {n} is then 3, else 2. When only the single-sector test fires, the bank's sentence (a two-sector claim) does not fit
//   and no wording is given: {n} is left unfilled, so the composition withholds the text ("gate failed") and the
//   evidence stands. {by_construction} is always '' (dropped): "at least half" has no key in the threshold table and the
//   sectoral funds' share of the exposure is not an engine figure yet.
// Default awaiting the owner: severity 'attention'; affected share = the share the sentence names (top two or three).

import { defineRule, isNumber } from '../framework.ts';
import { fillTemplate } from '../compose.ts';
import { COVERAGE_BASE_EQUITY, componentsByShare, coverageClause, fmtPct, isSeriesLines } from './shared.ts';

/** wording: default awaiting the owner. */
const AND_S3 = ', and with {s3} at {p3} the top three make {p123}';

export const CON_06 = defineRule({
  id: 'CON-06',
  version: 1,
  family: 'concentration',
  modes: ['RO', 'RB'],
  section: 'concentration',
  driver: 'risk',
  swot: ['W', 'T'],
  legacy: ['L-W1', 'L-T1'],
  inputs: {
    sectors: { path: 'lookthrough.equity.sectors', is: isSeriesLines, coverageGate: true },
    top2Pct: { path: 'lookthrough.equity.sectorTop2Pct', is: isNumber, coverageGate: true },
    top3Pct: { path: 'lookthrough.equity.sectorTop3Pct', is: isNumber, coverageGate: true },
  },
  thresholds: ['top3_sector_pct', 'top2_sector_pct', 'single_sector_pct', 'coverage_qualify'],
  templates: {
    RO: {
      diagnosis: '{s1} at {p1} and {s2} at {p2} together make {p12}{coverage_clause}{and_s3}, so the portfolio effectively operates as a {n}-sector portfolio{by_construction}.',
      evidence: '',
      implication: '',
    },
  },
  evaluate(ctx) {
    const { top3_sector_pct: top3Bar, top2_sector_pct: top2Bar, single_sector_pct: singleBar, coverage_qualify: qualify } = ctx.t;
    const [s1, s2, s3] = componentsByShare(ctx.values.sectors, 'equity-sector');
    if (s1 === undefined) return [];
    const top2 = ctx.values.top2Pct;
    const top3 = ctx.values.top3Pct;
    const top2Hit = top2 >= top2Bar;
    const top3Hit = top3 >= top3Bar;
    const singleHit = s1.pct >= singleBar;
    if (!top2Hit && !top3Hit && !singleHit) return [];
    const withS3 = !top2Hit && top3Hit && s3 !== undefined;
    const line = (s: { key: string; pct: number }) =>
      ctx.evidence('sectors', { metric: `lookthrough.equity.sectors[${s.key}].pct`, value: s.pct, unit: 'pct' });
    const evidence = [line(s1), ...(s2 ? [line(s2)] : []), ...(withS3 && s3 ? [line(s3)] : []), ctx.evidence('top2Pct')];
    if (withS3) evidence.push(ctx.evidence('top3Pct'));
    const fills: Record<string, string> = {
      s1: s1.label, p1: fmtPct(s1.pct), p12: fmtPct(top2), by_construction: '',
      coverage_clause: coverageClause(ctx.lowestCoverage('sectors', 'top2Pct', 'top3Pct'), qualify, COVERAGE_BASE_EQUITY),
    };
    if (s2 !== undefined) Object.assign(fills, { s2: s2.label, p2: fmtPct(s2.pct) });
    if (top2Hit || top3Hit) {
      fills.n = withS3 ? '3' : '2';
      const clause = withS3 && s3 ? fillTemplate(AND_S3, { s3: s3.label, p3: fmtPct(s3.pct), p123: fmtPct(top3) }) : { text: '' };
      fills.and_s3 = 'text' in clause ? clause.text : '';
    } else {
      fills.and_s3 = '';
    }
    return [{
      severity: 'attention' as const,
      affectedShare: Math.min(1, Math.max(0, (withS3 ? top3 : top2) / 100)),
      evidence,
      fills,
    }];
  },
});
