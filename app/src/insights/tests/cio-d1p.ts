// CIO-D1P: the performance family's "what is right" (FRAMEWORK b.7, positives with a figure). CIO-D1's own laggards (its
// evaluate is called: nothing computed twice) against the fund money with returns: a positive when the persistent laggards
// hold under 5% of it (the ticket's example; a default awaiting the owner). Never a default sentence: not evaluated
// without returns, silent when the share is 5% or more (CIO-D1 then speaks) or the returns cover too little of the funds.

import type { CioTest } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { CIO_D1, fofRatioGapsOf, isCompared, isIndexTracker, lagOf } from './cio-d1.ts';
import { PART2_DEFAULTS } from '../defaults.ts';
import { draft, positiveAllowed } from '../draft.ts';
import { asOfOf, bookOf, clean, derived, fundCr } from '../shared.ts';

export type D1PFigures = { laggardsCr: number; fundsWithReturnsCr: number; shareOfFunds: number; fundsWithReturns: number; fundsCr: number; coverage: number;
  /** D312: index funds and ETFs are left out, so the sentences speak of active funds; absent when none is held. */ activeOnly?: true };

export const CIO_D1P: CioTest = {
  id: 'CIO-D1P', version: 1, section: 'return', family: 'performance',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const d1 = CIO_D1.evaluate(facts);
    if (d1.kind === 'missing') return d1;
    const all = facts.funds.filter((f) => f.product.kind === 'value' && (f.product.v === 'MF' || f.product.v === 'ETF'));
    const funds = all.filter((f) => !isIndexTracker(f)); // D312
    // W-201 round 2: only the funds read against a benchmark count (a fund with no benchmark row is not "not lagging")
    const withPerf = funds.filter((f) => f.perf.kind === 'value' && isCompared(f));
    const fundsCr = funds.reduce((t, f) => t + fundCr(f), 0);
    const perfCr = clean(withPerf.reduce((t, f) => t + fundCr(f), 0));
    // W-201 (review item 4): every lagging fund with returns counts, by D1's own rule (lagOf); D1's 1% floor gates its
    // finding, not this share
    const lagCr = clean(withPerf.filter((f) => lagOf(f, facts) !== null).reduce((t, f) => t + fundCr(f), 0));
    const share = perfCr > 0 ? lagCr / perfCr : 1;
    const coverage = fundsCr > 0 ? perfCr / fundsCr : 0;
    const cls = evidenceClassOf({ coverage, asOfs: [...new Set(withPerf.map((f) => asOfOf(f.perf, facts.asOf)))], reviewAsOf: facts.asOf });
    if (share >= PART2_DEFAULTS.positiveLaggardMaxShare) return { kind: 'silent', reason: `persistent laggards hold ${clean(share * 100)}% of the fund money with returns` };
    if (!positiveAllowed(cls.cls)) return { kind: 'silent', reason: 'returns cover too little of the fund money for a positive' };
    const figures: D1PFigures = { laggardsCr: lagCr, fundsWithReturnsCr: perfCr, shareOfFunds: clean(share), fundsWithReturns: withPerf.length, fundsCr: clean(fundsCr), coverage: clean(coverage), ...(funds.length < all.length ? { activeOnly: true as const } : {}) };
    return { kind: 'findings', findings: [draft({ subjects: ['book:fund-returns'], valueCr: perfCr, bookCr: book.cr, severity: 'positive', material: true, cls, coverage, figures,
      evidence: [derived(facts, 'd1p.laggardsCr', lagCr, 'cr'), derived(facts, 'd1p.shareOfFunds', share, 'ratio', coverage),
        // W-218 (V-199 item 11): the count and the money the text prints
        derived(facts, 'd1p.fundsWithReturns', withPerf.length, 'count'), derived(facts, 'd1p.fundsWithReturnsCr', perfCr, 'cr'),
        // D260: a tracking fund of funds is read against its own ratio; whether that includes the underlying scheme's is not known
        ...fofRatioGapsOf(withPerf, facts).map((x) => derived(facts, `d1p.fofRatio.${x.f.key}`, x.terBp, 'bp'))] })] };
  },
};
