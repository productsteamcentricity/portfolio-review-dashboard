// CIO-H3 (new, W-208 stage 2): fund-of-funds fee layering. FRAMEWORK a: a fund of funds of at least 1% of the book pays two
// layers of expense: its own (the Expense Ratio file's base ratio of the plan held) and the expense of the schemes it buys,
// which is charged inside their own NAV. Only the first layer is on file. So the finding carries the fund of funds' value,
// its own layer in rupees a year where the plan and its ratio are known, and names the missing fee: the underlying schemes'
// expense ratio. With that core input missing the finding is data limited ("to confirm"), never a cost figure for both
// layers. Could mislead (FRAMEWORK, "underlying TER unknown"): the own layer is already inside the disclosed cost CIO-H2
// counts, so it is never added again (caveat noted); an index fund or ETF is no fund of funds (the adapter's word rule).
// Round 2 (D252): material only when the own layer priced reaches the rupee floor; with nothing priced it is a data-limited
// note of the amount held, not material.

import type { CioTest, Stage2Caveat } from '../finding.ts';
import type { FundFact, HoldingFact } from '../facts.ts';
import { STAGE2_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { absent, bookOf, byValueThenKey, clean, derived, fundCr, fundRow, holdingRow, RUPEES_PER_CR, rupeeTest, val } from '../shared.ts';

export const H3_MISSING_FEE = 'the expense ratio of the schemes each fund of funds holds (the underlying layer)';

export type H3Figures = {
  fofCr: number; funds: Array<{ fund: string; valueCr: number }>;
  /** The own layer on the holdings whose plan and ratio are known: value, rupees a year, basis points on that value. */
  ownPricedCr: number; ownLayerRupeesPerYear: number; ownLayerBp: number | null;
  /** Holdings of the funds of funds whose plan or ratio is not on file: value only. */
  ownUnpricedCr: number;
  ownUnpriced: Array<{ id: string; valueCr: number; reason: string }>;
  /** Always false: the own layer is part of CIO-H2's disclosed cost. */
  addsToDisclosedCost: false;
  missingFee: string;
  caveats: Stage2Caveat[];
};

const terOf = (f: FundFact, h: HoldingFact): { bp: number } | { why: string } => {
  if (h.plan.kind !== 'value') return { why: `plan: ${h.plan.reason}` };
  const t = h.plan.v === 'regular' ? f.ter.regular : f.ter.direct;
  return t.kind === 'value' ? { bp: t.v } : { why: t.reason };
};

export const CIO_H3: CioTest = {
  id: 'CIO-H3', version: 2, section: 'cost', family: 'cost',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const s2 = facts.stage2;
    if (!s2) return { kind: 'missing', missing: [absent('stage2', 'the adapter gives no stage-2 facts')] };
    const fof = new Set(s2.fundOfFunds);
    const all = facts.funds.filter((f) => fof.has(f.key));
    if (all.length === 0) return { kind: 'silent', reason: 'the scope holds no fund of funds' };
    const d = STAGE2_DEFAULTS;
    const big = all.filter((f) => (fundCr(f) / book.cr) * 100 >= d.h3MinFundPct).sort(byValueThenKey);
    if (big.length === 0) return { kind: 'silent', reason: `no fund of funds is ${d.h3MinFundPct}% of the book` };
    let pricedCr = 0;
    let rupees = 0;
    let unpricedCr = 0;
    const unpriced: H3Figures['ownUnpriced'] = [];
    const hs: HoldingFact[] = [];
    for (const f of big) {
      for (const h of facts.holdings.filter((x) => x.fundKey === f.key)) {
        const v = val(h.valueCr);
        if (v === null) continue;
        hs.push(h);
        const ter = terOf(f, h);
        if ('why' in ter) { unpricedCr += v; unpriced.push({ id: h.id, valueCr: v, reason: ter.why }); continue; }
        pricedCr += v;
        rupees += (v * RUPEES_PER_CR * ter.bp) / 1e4;
      }
    }
    const fofCr = clean(big.reduce((t, f) => t + fundCr(f), 0));
    pricedCr = clean(pricedCr);
    rupees = clean(rupees);
    const caveats: Stage2Caveat[] = [
      { code: 'own-layer-in-h2', subjects: big.map((f) => f.key), effect: 'noted' },
      { code: 'underlying-fee-not-on-file', subjects: big.map((f) => f.key), effect: 'downgraded' },
    ];
    const figures: H3Figures = {
      fofCr, funds: big.map((f) => ({ fund: f.key, valueCr: fundCr(f) })), ownPricedCr: pricedCr, ownLayerRupeesPerYear: rupees,
      ownLayerBp: pricedCr > 0 ? clean((rupees / (pricedCr * RUPEES_PER_CR)) * 1e4) : null, ownUnpricedCr: clean(unpricedCr), ownUnpriced: unpriced,
      addsToDisclosedCost: false, missingFee: H3_MISSING_FEE, caveats,
    };
    return {
      kind: 'findings', findings: [draft({
        subjects: big.map((f) => f.key), valueCr: fofCr, bookCr: book.cr, severity: 'watch', material: rupees > 0 && rupeeTest(rupees, book.cr).material,
        cls: { cls: 'data-limited', why: [`a core input is not on file: ${H3_MISSING_FEE}`] }, coverage: fofCr > 0 ? pricedCr / fofCr : 0, figures,
        evidence: [derived(facts, 'h3.fofCr', fofCr, 'cr'), derived(facts, 'h3.ownLayerRupeesPerYear', rupees, 'inr', fofCr > 0 ? pricedCr / fofCr : 0)],
        rows: { funds: big.map((f) => fundRow(f, book.cr)), holdings: hs.map((h) => holdingRow(h, book.cr)) },
      })],
    };
  },
};
