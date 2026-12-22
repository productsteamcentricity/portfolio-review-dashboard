// CIO-H1 (new): the cost of Regular plans. FRAMEWORK a: value x (TER Regular minus TER Direct), in rupees and basis points
// a year; relevant from Rs 1 lakh a year. Only base expense ratios of the Expense Ratio file, never another plan's figure
// (CLAUDE.md rule 3): a Regular holding without both ratios is listed as not priced, with its value. Plan not stated: the
// holding is listed apart, never assumed Regular. Differences carried in basis points (decision 4a).

import type { CioTest } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { FundFact, HoldingFact } from '../facts.ts';
import { INSIGHT_DEFAULTS } from '../defaults.ts';
import { absent, asOfOf, bookOf, clean, derived, holdingRow, RUPEES_PER_CR, rupeeTest, val } from '../shared.ts';

export type H1Figures = {
  /** Regular holdings priced (both ratios known), their value, the rupees a year above Direct and the gap they average. */
  regularCr: number; rupeesPerYear: number; bpsOnRegular: number; bpsOfBook: number;
  /** Regular holdings without both ratios, and mutual-fund holdings whose plan is not stated: value only, not priced. */
  unpricedRegularCr: number; planNotStatedCr: number;
};

const isMf = (h: HoldingFact): boolean => h.product.kind === 'value' && (h.product.v === 'MF' || h.product.v === 'SIF');

export const CIO_H1: CioTest = {
  id: 'CIO-H1', version: 1, section: 'cost', family: 'cost',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const mf = facts.holdings.filter((h) => isMf(h) && val(h.valueCr) !== null);
    if (mf.length === 0) return { kind: 'missing', missing: [absent('holdings', 'the scope holds no mutual fund', 'NOT APPLICABLE')] };
    const funds = new Map(facts.funds.map((f) => [f.key, f]));
    const fundOf = (h: HoldingFact): FundFact | undefined => (h.fundKey !== null ? funds.get(h.fundKey) : undefined);
    const regular = mf.filter((h) => h.plan.kind === 'value' && h.plan.v === 'regular');
    const notStated = mf.filter((h) => h.plan.kind === 'missing' && h.plan.status !== 'NOT APPLICABLE');
    const priced = regular.filter((h) => { const f = fundOf(h); return f !== undefined && f.ter.regular.kind === 'value' && f.ter.direct.kind === 'value'; });
    if (regular.length === 0) {
      if (notStated.length > 0) return { kind: 'missing', missing: [absent('holdings[].plan', `the plan of ${notStated.length} mutual-fund holding(s) is not stated and none is stated Regular`)] };
      return { kind: 'silent', reason: 'no holding is in a Regular plan' };
    }
    if (priced.length === 0) {
      const f = fundOf(regular[0]!);
      const why = f === undefined ? 'the holding is no fund of the look-through' : f.ter.regular.kind === 'missing' ? f.ter.regular.reason : f.ter.direct.kind === 'missing' ? f.ter.direct.reason : 'not priced';
      return { kind: 'missing', missing: [absent('funds[].ter', `no Regular holding has both base expense ratios (${why})`)] };
    }
    let rupees = 0;
    let cr = 0;
    for (const h of priced) {
      const f = fundOf(h)!;
      const gap = (f.ter.regular as { v: number }).v - (f.ter.direct as { v: number }).v;
      const v = val(h.valueCr)!;
      cr += v;
      rupees += (v * RUPEES_PER_CR * gap) / 1e4;
    }
    rupees = clean(rupees);
    cr = clean(cr);
    const sumOf = (hs: HoldingFact[]): number => clean(hs.reduce((t, h) => t + (val(h.valueCr) ?? 0), 0));
    const unpriced = sumOf(regular.filter((h) => !priced.includes(h)));
    const t = rupeeTest(rupees, book.cr);
    if (rupees < INSIGHT_DEFAULTS.h1MinRupeesPerYear) return { kind: 'silent', reason: `Regular plans cost Rs ${Math.round(rupees)} a year more than Direct, under Rs ${INSIGHT_DEFAULTS.h1MinRupeesPerYear}` };
    const figures: H1Figures = {
      regularCr: cr, rupeesPerYear: rupees, bpsOnRegular: clean((rupees / (cr * RUPEES_PER_CR)) * 1e4), bpsOfBook: t.bookBps,
      unpricedRegularCr: unpriced, planNotStatedCr: sumOf(notStated),
    };
    const coverage = cr / (cr + unpriced + figures.planNotStatedCr);
    const terAsOf = priced.map((h) => asOfOf(fundOf(h)!.ter.regular, facts.asOf));
    const cls = evidenceClassOf({ coverage, asOfs: terAsOf, reviewAsOf: facts.asOf, proxies: ['plan read from the instrument name'] });
    return {
      kind: 'findings', findings: [{
        subjects: [...new Set(priced.map((h) => h.fundKey!))], affectedValueCr: cr, affectedShare: clean(cr / book.cr), severity: t.severity, material: t.severity === 'attention', // W-205 (review item 12): the D236.4 floor before Needs attention
       
        evidenceClass: cls.cls, classWhy: cls.why, coverage: clean(coverage), figures,
        evidence: [
          derived(facts, 'h1.regularCr', cr, 'cr'), derived(facts, 'h1.rupeesPerYear', rupees, 'inr', coverage),
          derived(facts, 'h1.bpsOnRegular', figures.bpsOnRegular, 'bp'), derived(facts, 'h1.bpsOfBook', t.bookBps, 'bp'),
        ],
        rows: { funds: [], pairs: [], companies: [], holdings: [...regular, ...notStated].map((h) => holdingRow(h, book.cr)) },
        guards: [{ code: 'plan-from-name', subjects: regular.map((h) => h.id), effect: 'noted' }],
      }],
    };
  },
};
