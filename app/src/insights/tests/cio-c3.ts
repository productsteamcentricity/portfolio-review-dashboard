// CIO-C3 (new): uncompensated concentration. FRAMEWORK a: a line of at least 10% of the book behind its benchmark since
// purchase: each of its holdings' XIRR below its benchmark XIRR by at least 10 basis points (PERF-06's printed-gap floor;
// a line with one holding ahead is not called behind). The rupees a year are each holding's value x its gap (a rate a year
// on the value held: an approximation, said so by the method). Could mislead: XIRR periods differ by holding (each holding's
// days are carried); a holding whose return data CIO-D5 flags makes the finding data limited ("to confirm").

import type { CioTest, DraftFinding } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { PART2_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { detailOf } from '../exposure.ts';
import { flaggedHoldings } from '../return-checks.ts';
import { isIndexTracker } from './cio-d1.ts';
import { isTrackerFundOfFunds } from '../../engine/returns/own-index.ts';
import { bookOf, clean, derived, holdingRow, linesOf, RUPEES_PER_CR, shareSeverity, val, rupeeTest } from '../shared.ts';

/** CR-0044: the lines left out, when one of them is a fund of funds. */
export const OR_HOLDER = 'an index fund, an ETF or a fund of funds that holds them';

export type C3Figures = {
  line: { key: string; label: string; valueCr: number; pct: number }; sleeve: string;
  holdings: Array<{ id: string; xirr: number; bmXirr: number; gapBp: number; days: number | null; valueCr: number }>;
  minGapBp: number; rupeesPerYear: number;
};

export const CIO_C3: CioTest = {
  id: 'CIO-C3', version: 1, section: 'risk', family: 'performance',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const p = PART2_DEFAULTS;
    const big = linesOf(facts).filter((l) => (l.valueCr / book.cr) * 100 >= p.c3MinLinePct);
    if (big.length === 0) return { kind: 'silent', reason: `no line is ${p.c3MinLinePct}% of the book` };
    const flagged = flaggedHoldings(facts);
    const findings: DraftFinding[] = [];
    let anyReturns = false;
    let tracker = false, fof = false; // D312: an index fund or ETF is not behind for trailing its index
    for (const l of big) {
      const rs = l.holdings.map((h) => ({ h, r: det.d.holdings[h.id]?.returns }));
      if (rs.some((x) => !x.r || x.r.xirr.kind === 'missing' || x.r.bmXirr.kind === 'missing')) continue;
      anyReturns = true;
      const hs = rs.map(({ h, r }) => ({ id: h.id, xirr: val(r!.xirr)!, bmXirr: val(r!.bmXirr)!, gapBp: clean((val(r!.bmXirr)! - val(r!.xirr)!) * 100), days: val(r!.holdingDays), valueCr: val(h.valueCr) ?? 0 }));
      if (!hs.every((x) => x.gapBp >= p.c3MinGapBp)) continue;
      const fund = facts.funds.find((f) => f.key === l.key);
      if (fund && isIndexTracker(fund)) { tracker = true; fof ||= isTrackerFundOfFunds(fund.category, fund.label); continue; }
      const rupees = clean(hs.reduce((t, x) => t + (x.valueCr * RUPEES_PER_CR * x.gapBp) / 1e4, 0));
      const bad = hs.filter((x) => flagged.has(x.id)).map((x) => x.id);
      const cls = bad.length > 0 ? { cls: 'data-limited' as const, why: [`return data to confirm (CIO-D5): ${bad.join(', ')}`] } : evidenceClassOf({ coverage: 1, asOfs: [], reviewAsOf: facts.asOf });
      const sleeve = l.holdings[0]!.assetClass ?? 'Unknown';
      const figures: C3Figures = { line: { key: l.key, label: l.label, valueCr: l.valueCr, pct: clean((l.valueCr / book.cr) * 100) }, sleeve, holdings: hs, minGapBp: Math.min(...hs.map((x) => x.gapBp)), rupeesPerYear: rupees };
      findings.push(draft({
        // W-205 (review item 12): a return gap is under Needs attention only from Rs 10 lakh a year or 10 basis points of the book
        subjects: [l.key], valueCr: l.valueCr, bookCr: book.cr, severity: shareSeverity(l.valueCr / book.cr), material: rupeeTest(rupees, book.cr).severity === 'attention', cls, coverage: 1, figures,
        evidence: [derived(facts, `c3.${l.key}.pct`, figures.line.pct, 'pct'), ...hs.map((x) => derived(facts, `c3.${x.id}.gapBp`, x.gapBp, 'bp')), derived(facts, `c3.${l.key}.rupeesPerYear`, rupees, 'inr')],
        rows: { holdings: l.holdings.map((h) => holdingRow(h, book.cr)) },
        guards: bad.length > 0 ? [{ code: 'return-data-to-confirm', subjects: bad, effect: 'downgraded' }] : [],
      }));
    }
    if (!anyReturns) return { kind: 'missing', missing: [{ fact: 'detail.holdings[].returns', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: `no line of ${p.c3MinLinePct}% of the book has an XIRR and a benchmark XIRR for every holding` }] };
    if (findings.length === 0) return { kind: 'silent', reason: `no large line${tracker ? ` other than ${fof ? OR_HOLDER : 'an index fund or ETF'}` : ''} is behind its benchmark` };
    return { kind: 'findings', findings };
  },
};
