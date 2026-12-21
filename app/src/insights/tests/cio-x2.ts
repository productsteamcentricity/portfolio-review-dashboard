// CIO-X2 (rule bank TIME-01, W-208 stage 2): recent money and short records, a qualifier of the return findings. FRAMEWORK a:
// the share of the money invested in the 12 months before the review; relevant from 30% (FRAMEWORK). Read from the base
// file's purchase date and invested value, which both dashboards carry: a holding first bought within the 12 months is
// recent money in full. The IRR file's own flows would also count top-ups into older holdings; the facts do not carry
// them, so the share is a LOWER BOUND (said so: `lowerBound`) and silence never means "the money is seasoned" (no positive
// is made). Holdings under a year old whose XIRR is quoted are listed: an annual rate on under a year of history (the house
// rule: nothing is annualised under a year). Supporting information only (material false): it changes how a return
// finding reads, never a page-1 item of its own. Caveats: merged folios carry the first row's date (DATA_DICTIONARY 5.3).
// Round 2 (D252): the share is OF THE MONEY DATED ("at least X% of the value dated"), never of the portfolio: the base is
// named (`shareBase`) and the dated share of the book carried; under the coverage default the finding is data limited and
// carries no share of the whole (`shareOfWhole` null always: the undated money's age is unknown).

import type { CioTest, Stage2Caveat } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { HoldingFact } from '../facts.ts';
import { STAGE2_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { detailOf } from '../exposure.ts';
import { daysBetween } from '../../observations/framework.ts';
import { absent, bookOf, clean, derived, holdingRow, val } from '../shared.ts';

export type X2Figures = {
  /** Invested value of the holdings with a purchase date and an invested value (the base), and of the recent ones. */
  baseInvestedCr: number; recentInvestedCr: number; recentShareOfDated: number; lowerBound: true;
  shareBase: 'invested value of the holdings with a purchase date'; datedValueShareOfBook: number; shareOfWhole: null;
  recentHoldings: number; youngestDays: number | null;
  /** Holdings under a year old with an XIRR quoted: an annual rate on under a year. */
  shortRecords: Array<{ id: string; days: number; xirr: number }>;
  coverage: number;
  caveats: Stage2Caveat[];
};

export const CIO_X2: CioTest = {
  id: 'CIO-X2', version: 2, section: 'data', family: 'timing',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const d = STAGE2_DEFAULTS;
    const read: Array<{ h: HoldingFact; days: number; inv: number; xirr: number | null }> = [];
    for (const h of facts.holdings) {
      const r = det.d.holdings[h.id]?.returns;
      if (!r || r.purchaseDate.kind === 'missing' || r.investedCr.kind === 'missing' || !(r.investedCr.v > 0)) continue;
      const days = daysBetween(r.purchaseDate.v, facts.asOf);
      if (days === null || days < 0) continue;
      read.push({ h, days, inv: r.investedCr.v, xirr: val(r.xirr) });
    }
    if (read.length === 0) return { kind: 'missing', missing: [absent('detail.holdings[].returns.purchaseDate', 'no holding has both a purchase date and an invested value')] };
    const recent = read.filter((x) => x.days < d.x2RecentDays);
    const base = clean(read.reduce((t, x) => t + x.inv, 0));
    const rec = clean(recent.reduce((t, x) => t + x.inv, 0));
    const readValue = clean(read.reduce((t, x) => t + (val(x.h.valueCr) ?? 0), 0));
    const coverage = Math.min(1, readValue / book.cr);
    const caveats: Stage2Caveat[] = [
      { code: 'top-ups-unseen', subjects: ['book'], effect: 'noted' },
      { code: 'purchase-first-row', subjects: read.map((x) => x.h.id), effect: 'noted' },
    ];
    const figures: X2Figures = {
      baseInvestedCr: base, recentInvestedCr: rec, recentShareOfDated: clean(rec / base), lowerBound: true,
      shareBase: 'invested value of the holdings with a purchase date', datedValueShareOfBook: clean(coverage), shareOfWhole: null, recentHoldings: recent.length,
      youngestDays: read.length > 0 ? Math.min(...read.map((x) => x.days)) : null,
      shortRecords: recent.filter((x) => x.xirr !== null).map((x) => ({ id: x.h.id, days: x.days, xirr: x.xirr! })).sort((a, b) => a.days - b.days || (a.id < b.id ? -1 : 1)),
      coverage: clean(coverage), caveats,
    };
    if (figures.recentShareOfDated < d.x2RecentMinShare) return { kind: 'silent', reason: `at least ${(figures.recentShareOfDated * 100).toFixed(1)}% of the invested value dated (the holdings with a purchase date) is under a year old, under ${d.x2RecentMinShare * 100}% (a lower bound: no positive is made)` };
    const cls = evidenceClassOf({ coverage, asOfs: [], reviewAsOf: facts.asOf, proxies: ['the purchase date of the base file (top-ups not seen)'] });
    return {
      kind: 'findings', findings: [draft({
        subjects: recent.map((x) => x.h.id), valueCr: clean(recent.reduce((t, x) => t + (val(x.h.valueCr) ?? 0), 0)), bookCr: book.cr, severity: 'watch', material: false, cls, coverage, figures,
        evidence: [derived(facts, 'x2.recentInvestedCr', rec, 'cr'), derived(facts, 'x2.baseInvestedCr', base, 'cr', coverage), derived(facts, 'x2.recentShareOfDated', figures.recentShareOfDated, 'ratio')],
        rows: { holdings: recent.map((x) => holdingRow(x.h, book.cr)) },
      })],
    };
  },
};
