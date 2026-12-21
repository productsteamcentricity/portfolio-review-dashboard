// CIO-A2 (rule bank DIV-03/04/05): overlapping pairs merged into clusters with a hub. FRAMEWORK a: pairs at or above D-030's
// high band (35%) join their funds into connected clusters; one finding per cluster, never per pair; the hub is the member
// with the highest mean overlap with every other fund of the matrix. Relevant when the cluster holds at least 10% of the
// value of the funds in the matrix (every wrapper with a company list: mutual funds, PMS, AIF). Could mislead: an index fund with an active one is "same market", not two active fees; a hybrid
// against an equity fund is on whole-fund weights. Each pair row says its kind; a cluster whose every edge is such a pair is
// downgraded to watch.

import type { CioTest, DraftFinding, Guard } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { D030, INSIGHT_DEFAULTS } from '../defaults.ts';
import {
  absent, asOfOf, bookOf, clean, clustersOf, derived, fundCr, fundRow, isEquityFund, meanOverlap, missingFact, pairRows,
  sharedCompanies,
} from '../shared.ts';

export type A2Figures = {
  funds: number; pairsInCluster: number; pairsAtBand: number; bandPct: number; maxPairPct: number;
  hub: string; hubMeanPct: number; clusterCr: number; shareOfMatrixFunds: number;
  /** Pairs by kind inside the cluster at the band (active, index-active, index-index, hybrid-equity, unknown). */
  byKind: Record<string, number>;
};

export const CIO_A2: CioTest = {
  id: 'CIO-A2', version: 1, section: 'construction', family: 'same-job',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    if (facts.overlap.kind === 'missing') return { kind: 'missing', missing: [missingFact('overlap', facts.overlap)] };
    const funds = new Map(facts.funds.map((f) => [f.key, f]));
    // W-205 (review item 7): one definition of a pair for page 1, page 2 and the overlap section's figures: the pairs of the
    // equity funds (page 2's), each at the matrix's own figure; a hybrid fund's pairs are left out and the pages say so
    const rows = pairRows(facts.overlap.v, funds).filter((p) => isEquityFund(funds.get(p.a)!) && isEquityFund(funds.get(p.b)!));
    if (rows.length === 0) return { kind: 'missing', missing: [absent('overlap', 'fewer than two funds with a company list', 'NOT APPLICABLE')] };
    const band = D030.pairHighPct;
    const inMatrix = new Set(rows.flatMap((p) => [p.a, p.b]));
    const eqCr = facts.funds.filter((f) => inMatrix.has(f.key)).reduce((t, f) => t + fundCr(f), 0);
    const eqKeys = new Set(rows.flatMap((p) => [p.a, p.b]));
    const means = meanOverlap(facts.overlap.v.filter((p) => eqKeys.has(p.a) && eqKeys.has(p.b)));
    const asOf = asOfOf(facts.overlap, facts.asOf);
    const findings: DraftFinding[] = [];
    for (const members of clustersOf(rows, funds, band)) {
      const keys = new Set(members.map((f) => f.key));
      const inside = rows.filter((p) => keys.has(p.a) && keys.has(p.b));
      const atBand = inside.filter((p) => p.pct >= band);
      const clusterCr = clean(members.reduce((t, f) => t + fundCr(f), 0));
      const shareOfEq = eqCr > 0 ? clusterCr / eqCr : 1;
      if (shareOfEq < INSIGHT_DEFAULTS.a2ClusterMinShareOfEquity) continue;
      const hub = [...members].sort((a, b) => (means.get(b.key) ?? 0) - (means.get(a.key) ?? 0) || fundCr(b) - fundCr(a) || (a.key < b.key ? -1 : 1))[0]!;
      const byKind: Record<string, number> = {};
      for (const p of atBand) byKind[p.kind] = (byKind[p.kind] ?? 0) + 1;
      const guards: Guard[] = [];
      const ia = atBand.filter((p) => p.kind === 'index-active' || p.kind === 'index-index');
      const he = atBand.filter((p) => p.kind === 'hybrid-equity');
      const sameMarketOnly = ia.length + he.length === atBand.length;
      if (ia.length > 0) guards.push({ code: 'index-active-pair', subjects: ia.map((p) => `${p.a}|${p.b}`), effect: sameMarketOnly ? 'downgraded' : 'noted' });
      if (he.length > 0) guards.push({ code: 'hybrid-equity-pair', subjects: he.map((p) => `${p.a}|${p.b}`), effect: sameMarketOnly ? 'downgraded' : 'noted' });
      const maxPairPct = atBand.reduce((m, p) => Math.max(m, p.pct), 0);
      const severity = sameMarketOnly ? 'watch' : maxPairPct >= D030.pairVeryHighPct ? 'attention' : 'watch';
      const cls = evidenceClassOf({ coverage: 1, asOfs: [asOf, ...members.map((f) => asOfOf(f.companies, facts.asOf))], reviewAsOf: facts.asOf });
      const figures: A2Figures = {
        funds: members.length, pairsInCluster: inside.length, pairsAtBand: atBand.length, bandPct: band, maxPairPct,
        hub: hub.key, hubMeanPct: means.get(hub.key) ?? 0, clusterCr, shareOfMatrixFunds: clean(shareOfEq), byKind,
      };
      findings.push({
        subjects: members.map((f) => f.key), affectedValueCr: clusterCr, affectedShare: clean(clusterCr / book.cr), severity, material: true,
        evidenceClass: cls.cls, classWhy: cls.why, coverage: 1, figures,
        evidence: [
          derived(facts, 'a2.pairsAtBand', atBand.length, 'count'), derived(facts, 'a2.maxPairPct', maxPairPct, 'pct'),
          derived(facts, 'a2.hub', hub.key, 'label'), derived(facts, 'a2.hubMeanPct', figures.hubMeanPct, 'pct'),
          derived(facts, 'a2.clusterCr', clusterCr, 'cr'),
        ],
        rows: { funds: members.map((f) => fundRow(f, book.cr)), pairs: inside, companies: sharedCompanies(members).slice(0, INSIGHT_DEFAULTS.topCompanies), holdings: [] },
        guards,
      });
    }
    if (findings.length === 0) return { kind: 'silent', reason: `no cluster of pairs at ${band}% or more holds ${INSIGHT_DEFAULTS.a2ClusterMinShareOfEquity} of the funds in the matrix` };
    return { kind: 'findings', findings };
  },
};
