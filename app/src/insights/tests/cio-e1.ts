// CIO-E1 (rule bank ALL-01): effective equity above labelled. FRAMEWORK a: the Equity-labelled value plus each hybrid
// line's equity sleeve (its look-through equity weight x its value; net of the hedged share the engine gives, gross beside
// it): the IPS port's measure (OD-13). Relevant when the hybrids' net equity is at least 5% of the book. A hybrid without a
// sleeve split is listed with its value, never split by guess (decision 6a); the coverage of the hybrids sets the class.

import type { CioTest } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { PART2_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { detailOf, expLines, exposureOf } from '../exposure.ts';
import { asOfOf, bookOf, clean, derived, shareSeverity } from '../shared.ts';

export type E1Figures = {
  labelledCr: number; labelledPct: number; hybridCr: number; hybrids: number;
  hybridEquityGrossCr: number; hybridEquityNetCr: number; effectivePct: number; effectiveGrossPct: number; gapPct: number;
  /** Hybrids without a sleeve split: value, Crore. */
  noSplitCr: number; noSplit: string[];
};

/** Categories whose funds hold equity as one sleeve among others (an arbitrage fund's equity is hedged). */
const HYBRID_CATEGORY = /arbitrage|hybrid|balanced advantage|dynamic asset|multi[- ]asset|equity savings/i;

export const CIO_E1: CioTest = {
  id: 'CIO-E1', version: 1, section: 'construction', family: 'allocation',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const lines = expLines(facts).filter((l) => l.valueCr > 0);
    // W-201 (review item 2): a line whose look-through is hybrid or arbitrage (its own hybrid flag, a hedged sleeve or a
    // hybrid category) is a hybrid line even when labelled Equity: its sleeve is counted, never the whole line as well
    const hedged = (l: (typeof lines)[number]): boolean => { const s = exposureOf(det.d, l)?.sleeves; return s !== undefined && s.kind === 'value' && s.v.hedgedPct > 0; };
    const isHyb = (l: (typeof lines)[number]): boolean => l.assetClass === 'Hybrid' || (l.fund?.hybrid ?? false) || HYBRID_CATEGORY.test(l.fund?.category ?? '') || hedged(l);
    const hyb = lines.filter(isHyb);
    // W-201 round 2: "labelled" is what the base file says (a hybrid labelled Equity counts in full); "effective" counts a
    // hybrid line by its equity sleeve net of hedges and every other Equity line in full. The finding is effective minus
    // labelled, fired at 5% of the book or more: a hybrid labelled Equity lowers the effective figure and fires nothing.
    const labelled = clean(lines.filter((l) => l.assetClass === 'Equity').reduce((t, l) => t + l.valueCr, 0));
    const plainEquity = clean(lines.filter((l) => l.assetClass === 'Equity' && !isHyb(l)).reduce((t, l) => t + l.valueCr, 0));
    if (hyb.length === 0) return { kind: 'silent', reason: 'no hybrid line: effective equity is the labelled equity' };
    let gross = 0; let net = 0; let splitCr = 0;
    const noSplit: string[] = []; let noSplitCr = 0; const asOfs: string[] = [];
    for (const l of hyb) {
      const s = exposureOf(det.d, l)?.sleeves;
      if (!s || s.kind === 'missing') { noSplit.push(l.key); noSplitCr += l.valueCr; continue; }
      const g = (l.valueCr * s.v.equityPct) / 100;
      gross += g; net += Math.max(0, g * (1 - s.v.hedgedPct / 100)); splitCr += l.valueCr; asOfs.push(asOfOf(s, facts.asOf));
    }
    const hybridCr = clean(hyb.reduce((t, l) => t + l.valueCr, 0));
    if (splitCr === 0) return { kind: 'missing', missing: [{ fact: 'detail.funds[].exposure.sleeves', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'no hybrid line has a sleeve split' }] };
    const coverage = splitCr / hybridCr;
    const figures: E1Figures = {
      labelledCr: labelled, labelledPct: clean((labelled / book.cr) * 100), hybridCr, hybrids: hyb.length, hybridEquityGrossCr: clean(gross), hybridEquityNetCr: clean(net),
      effectivePct: clean(((plainEquity + net) / book.cr) * 100), effectiveGrossPct: clean(((plainEquity + gross) / book.cr) * 100), gapPct: clean(((plainEquity + net - labelled) / book.cr) * 100),
      noSplitCr: clean(noSplitCr), noSplit,
    };
    const gap = (plainEquity + net - labelled) / book.cr;
    if (gap < PART2_DEFAULTS.e1MinGapShare) return { kind: 'silent', reason: `effective equity is ${figures.gapPct} points of the book above the labelled, under ${PART2_DEFAULTS.e1MinGapShare * 100}` };
    const cls = evidenceClassOf({ coverage, asOfs: [...new Set(asOfs)], reviewAsOf: facts.asOf });
    return {
      kind: 'findings', findings: [draft({
        subjects: hyb.map((l) => l.key), valueCr: clean(gap * book.cr), bookCr: book.cr, severity: shareSeverity(gap), material: true, cls, coverage, figures,
        evidence: [derived(facts, 'e1.labelledPct', figures.labelledPct, 'pct'), derived(facts, 'e1.effectivePct', figures.effectivePct, 'pct', coverage), derived(facts, 'e1.effectiveGrossPct', figures.effectiveGrossPct, 'pct', coverage)],
        guards: noSplit.length > 0 ? [{ code: 'hybrid-no-split', subjects: noSplit, effect: 'noted' }] : [],
      })],
    };
  },
};
