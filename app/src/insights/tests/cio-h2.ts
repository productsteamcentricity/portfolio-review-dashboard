// CIO-H2 (new): total disclosed cost. FRAMEWORK a: each fund at the base expense ratio of the plan it is held in, in rupees
// and basis points of the book; always relevant when the scope holds a fund. Decision 7a: no assumed PMS or AIF fee enters
// it; their value is listed as "no fee on file". A mutual fund without its plan's ratio is
// listed as not priced with its value (decision 6a). Listed shares and bonds carry no fund fee (the cost engine's rule).
// Supporting information (material false): FRAMEWORK puts it on page 1 only above the profile's cost ceiling, which is no
// fact of this part; it stays on its page (the cost page and page 2's cost of the structure).

import type { CioTest } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { FundFact, HoldingFact } from '../facts.ts';
import { absent, asOfOf, bookOf, clean, derived, holdingRow, RUPEES_PER_CR, rupeeTest, val } from '../shared.ts';

export type H2Figures = {
  rupeesPerYear: number; pricedCr: number; bpsOfPriced: number;
  /** Basis points a year on the book less the value whose fee is not known (no fee on file, unpriced): listed shares and bonds
   * count at no fund fee, as the IPS "Portfolio Cost" row does; a value with no fee on file is outside the base, never a zero
   * cost (W-201, review item 12). */
  bpsOfBook: number;
  /** The base of bpsOfBook, Crore: the book less noFeeOnFileCr and unpricedCr. */
  baseCr: number;
  /** PMS and AIF value with no fee on file (never a default fee). */
  noFeeOnFileCr: number;
  /** Funds without the ratio of the plan held, or with the plan not stated; other products of unknown fee. */
  unpricedCr: number;
  /** Listed shares and bonds: no fund fee. */
  noFundFeeCr: number;
};

/** The plan whose ratio prices a fund holding (W-244: one rule for this test and the methodology page's cost row): an ETF,
 * or a holding whose plan does not apply (one plan), takes the file's one ratio, its Regular column; otherwise the plan
 * the holding states, and Regular where its name states none (CR-0036: as the cost section and the performance tables read it, so
 * that the pages and the cost section state one cost). */
export function planPricedAt(h: HoldingFact): 'regular' | 'direct' {
  const p = h.product.kind === 'value' ? h.product.v : null;
  const singlePlan = p === 'ETF' || (h.plan.kind === 'missing' && h.plan.status === 'NOT APPLICABLE');
  return singlePlan ? 'regular' : h.plan.kind === 'value' ? h.plan.v : 'regular';
}

export const CIO_H2: CioTest = {
  id: 'CIO-H2', version: 1, section: 'cost', family: 'cost',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const funds = new Map(facts.funds.map((f) => [f.key, f]));
    const priced: Array<{ h: HoldingFact; bps: number; asOf: string }> = [];
    const noFee: HoldingFact[] = [];
    const unpriced: HoldingFact[] = [];
    const noFundFee: HoldingFact[] = [];
    let anyFund = false;
    for (const h of facts.holdings) {
      if (val(h.valueCr) === null) continue;
      const p = h.product.kind === 'value' ? h.product.v : null;
      if (p === 'PMS' || p === 'AIF') { anyFund = true; noFee.push(h); continue; }
      if (p === 'EQUITY' || p === 'BOND') { noFundFee.push(h); continue; }
      if (p !== 'MF' && p !== 'SIF' && p !== 'ETF') { unpriced.push(h); continue; }
      anyFund = true;
      const f: FundFact | undefined = h.fundKey !== null ? funds.get(h.fundKey) : undefined;
      // an ETF (one plan) takes the file's one ratio, its Regular column
      const plan = planPricedAt(h);
      const ter = f ? f.ter[plan] : undefined;
      if (ter && ter.kind === 'value') priced.push({ h, bps: ter.v, asOf: asOfOf(ter, facts.asOf) });
      else unpriced.push(h);
    }
    if (!anyFund) return { kind: 'missing', missing: [absent('holdings', 'the scope holds no fund', 'NOT APPLICABLE')] };
    if (priced.length === 0) return { kind: 'missing', missing: [absent('funds[].ter', 'no fund held has the base expense ratio of its plan')] };
    const sum = (hs: HoldingFact[]): number => clean(hs.reduce((t, h) => t + (val(h.valueCr) ?? 0), 0));
    const pricedCr = clean(priced.reduce((t, x) => t + val(x.h.valueCr)!, 0));
    const rupees = clean(priced.reduce((t, x) => t + (val(x.h.valueCr)! * RUPEES_PER_CR * x.bps) / 1e4, 0));
    const t = rupeeTest(rupees, book.cr);
    const baseCr = clean(book.cr - sum(noFee) - sum(unpriced));
    const figures: H2Figures = {
      rupeesPerYear: rupees, pricedCr, bpsOfPriced: clean((rupees / (pricedCr * RUPEES_PER_CR)) * 1e4),
      bpsOfBook: baseCr > 0 ? clean((rupees / (baseCr * RUPEES_PER_CR)) * 1e4) : 0, baseCr,
      noFeeOnFileCr: sum(noFee), unpricedCr: sum(unpriced), noFundFeeCr: sum(noFundFee),
    };
    const feeBase = pricedCr + figures.noFeeOnFileCr + figures.unpricedCr;
    const coverage = feeBase > 0 ? pricedCr / feeBase : 0;
    const cls = evidenceClassOf({ coverage, asOfs: priced.map((x) => x.asOf), reviewAsOf: facts.asOf });
    return {
      kind: 'findings', findings: [{
        subjects: ['book'], affectedValueCr: clean(feeBase), affectedShare: clean(feeBase / book.cr), severity: t.severity, material: false,
        evidenceClass: cls.cls, classWhy: cls.why, coverage: clean(coverage), figures,
        evidence: [
          derived(facts, 'h2.rupeesPerYear', rupees, 'inr', coverage), derived(facts, 'h2.bpsOfBook', figures.bpsOfBook, 'bp', clean(baseCr / book.cr)),
          derived(facts, 'h2.pricedCr', pricedCr, 'cr'), derived(facts, 'h2.noFeeOnFileCr', figures.noFeeOnFileCr, 'cr'),
        ],
        rows: { funds: [], pairs: [], companies: [], holdings: [...noFee, ...unpriced].map((h) => holdingRow(h, book.cr)) },
        guards: noFee.length > 0 ? [{ code: 'no-fee-on-file', subjects: noFee.map((h) => h.id), effect: 'excluded' }] : [],
      }],
    };
  },
};
