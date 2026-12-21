// CIO-C2 (new): direct shares already held through funds. FRAMEWORK a: the share of the direct book (shares held directly,
// identified by the look-through) in companies the funds also hold, with each such company's value direct and through the
// funds (exposure.ts, the same calculation CIO-B1 reads). Relevant when at least half of the direct book. Could mislead:
// a fund's small weight in a company counts as "held" (each weight and its rupees are in the rows). Positive: the direct
// book is mostly in companies the funds do not hold.

import type { CioTest } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { PART2_DEFAULTS } from '../defaults.ts';
import { draft, positiveAllowed } from '../draft.ts';
import { detailOf, exposures } from '../exposure.ts';
import { absent, bookOf, clean, derived, shareSeverity } from '../shared.ts';

export type C2Figures = {
  directCr: number; directLines: number; overlappedCr: number; shareOfDirect: number; overlappedCompanies: number;
  /** The largest overlapped company: direct and through funds, and how many funds hold it. */
  largest: { key: string; label: string; directCr: number; viaFundsCr: number; funds: number } | null;
  fundsCoverage: number;
};

export const CIO_C2: CioTest = {
  id: 'CIO-C2', version: 1, section: 'risk', family: 'direct-equity',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const ex = exposures(facts, det.d);
    const direct = ex.companies.filter((c) => c.directCr > 0);
    if (direct.length === 0) return { kind: 'missing', missing: [absent('direct shares', 'the scope holds no share the look-through identifies', 'NOT APPLICABLE')] };
    const fundsEq = facts.funds.filter((f) => f.assetClass === 'Equity' || f.hybrid);
    const fundsEqCr = fundsEq.reduce((t, f) => t + (f.valueCr.kind === 'value' ? f.valueCr.v : 0), 0);
    const listedCr = fundsEq.filter((f) => f.companies.kind === 'value').reduce((t, f) => t + (f.valueCr.kind === 'value' ? f.valueCr.v : 0), 0);
    if (fundsEqCr > 0 && listedCr === 0) return { kind: 'missing', missing: [absent('funds[].companies', 'no equity fund has a company list')] };
    const fundsCoverage = fundsEqCr > 0 ? listedCr / fundsEqCr : 1;
    const directCr = clean(direct.reduce((t, c) => t + c.directCr, 0));
    const over = direct.filter((c) => c.viaFundsCr > 0);
    const overCr = clean(over.reduce((t, c) => t + c.directCr, 0));
    const share = directCr > 0 ? overCr / directCr : 0;
    const top = [...over].sort((a, b) => b.directCr + b.viaFundsCr - (a.directCr + a.viaFundsCr) || (a.key < b.key ? -1 : 1))[0];
    const figures: C2Figures = {
      directCr, directLines: direct.length, overlappedCr: overCr, shareOfDirect: clean(share), overlappedCompanies: over.length,
      largest: top ? { key: top.key, label: top.label, directCr: top.directCr, viaFundsCr: top.viaFundsCr, funds: top.via.filter((v) => v.route === 'fund').length } : null,
      fundsCoverage: clean(fundsCoverage),
    };
    const cls = evidenceClassOf({ coverage: fundsCoverage, asOfs: [], reviewAsOf: facts.asOf });
    const evidence = [derived(facts, 'c2.directCr', directCr, 'cr'), derived(facts, 'c2.overlappedCr', overCr, 'cr', fundsCoverage), derived(facts, 'c2.shareOfDirect', share, 'ratio')];
    const rows = { companies: [...over].sort((a, b) => (top && a.key === top.key ? -1 : top && b.key === top.key ? 1 : b.directCr - a.directCr || (a.key < b.key ? -1 : 1)))
      .map((c) => ({ key: c.key, label: c.label, via: c.via.filter((v) => v.route !== 'debt').map((v) => ({ fund: v.line, weightPct: v.weightPct, valueCr: v.valueCr })), totalCr: clean(c.directCr + c.viaFundsCr) })) };
    const guards = ex.hedged.length > 0 ? [{ code: 'hedged-net' as const, subjects: ex.hedged.map((x) => x.line), effect: 'noted' as const }] : [];
    if (share >= PART2_DEFAULTS.c2MinShareOfDirect) {
      return { kind: 'findings', findings: [draft({ subjects: over.map((c) => `company:${c.key}`), valueCr: overCr, bookCr: book.cr, severity: shareSeverity(overCr / book.cr), material: true, cls, coverage: fundsCoverage, figures, evidence, rows, guards })] };
    }
    if (!positiveAllowed(cls.cls)) return { kind: 'silent', reason: 'under half the direct book overlaps the funds, on lists too thin for a positive' };
    return { kind: 'findings', findings: [draft({ subjects: ['book:direct'], valueCr: directCr, bookCr: book.cr, severity: 'positive', material: true, cls, coverage: fundsCoverage, figures, evidence, rows, guards })] };
  },
};
