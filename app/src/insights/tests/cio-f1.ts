// CIO-F1 (new): one issuer across debt funds and direct bonds. FRAMEWORK a: each issuer's share of all the debt the book
// holds (the debt funds' and hybrids' debt sleeves through their issuer lists, and the bonds held directly through the bonds
// file; exposure.ts). Relevant when an issuer is above the IPS profile's single-issuer limit (15% without a profile), at the
// four decimals the IPS table judges a share at (exposure.ts aboveIpsMax; D270: an issuer exactly at the limit is inside it).
// A finding names a company. Government paper is an issuer too and counts toward the limit in the IPS row and the issuer table (CR-0046);
// it is summed apart here (guard noted), as cash lines are, which are no issuer. Issuers are matched across
// sources by the company identity of their names (engine/lookthrough/company.ts): no group map exists, so one group's
// different companies stay apart. Positive: no issuer above the limit and the debt of high quality by value.

import type { CioTest, DraftFinding } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { PART2_DEFAULTS } from '../defaults.ts';
import { draft, positiveAllowed } from '../draft.ts';
import { aboveIpsMax, detailOf, exposures, isLargestIssuerRow, issuerRowsOf, profileOf, singleIssuerWithin, sumCr } from '../exposure.ts';
import { absent, asOfOf, bookOf, clean, derived, shareSeverity } from '../shared.ts';

export type F1Figures = {
  issuer: { key: string; label: string }; totalCr: number; pctOfDebt: number; directCr: number; viaFundsCr: number; lines: number;
  debtCr: number; limitPct: number; sovereignCr: number; coverage: number;
  /** CR-0040 (V-234 D3): another row of the issuer table (government paper, another company) is larger; another is above the limit too. */
  notLargestRow?: true; othersAbove?: true;
};
export type F1PositiveFigures = { largest: { key: string; label: string; pctOfDebt: number } | null; limitPct: number; highGradePctOfCredit: number; debtCr: number; coverage: number;
  /** CR-0040 (KI-577): the IPS single-issuer row, which counts government debt, is not within its limit: no sentence says no issuer passes it. */
  issuerRowNotWithin?: true;
  /** CR-0040 (V-234 D3): `largest`, F1's largest company, is not the first row of the issuer table: no sentence calls it the largest issuer. */
  notLargestRow?: true };

export const CIO_F1: CioTest = {
  id: 'CIO-F1', version: 1, section: 'risk', family: 'debt',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const ex = exposures(facts, det.d);
    const notLooked = sumCr(ex.debtNotLooked);
    if (!(ex.debtCr > 0) && notLooked === 0) return { kind: 'missing', missing: [absent('debt lines', 'the scope holds no debt', 'NOT APPLICABLE')] };
    if (!(ex.debtWithIssuersCr > 0)) return { kind: 'missing', missing: [absent('detail.*.exposure.issuers', 'no debt line has an issuer list')] };
    const coverage = ex.debtWithIssuersCr / (ex.debtWithIssuersCr + notLooked);
    const prof = profileOf(det.d);
    const limitPct = 'missing' in prof ? PART2_DEFAULTS.f1IssuerMinPctOfDebt : prof.p.singleIssuerDebtPct;
    const asOfs = det.d.debt.kind === 'value' ? [asOfOf(det.d.debt, facts.asOf)] : [];
    const cls = evidenceClassOf({ coverage, asOfs, reviewAsOf: facts.asOf });
    const guards = ex.sovereignCr > 0 ? [{ code: 'sovereign-excluded' as const, subjects: ['sovereign'], effect: 'excluded' as const }] : [];
    const above = issuerRowsOf(det.d).filter((r) => aboveIpsMax(r.pct, limitPct)).length;
    const findings: DraftFinding[] = ex.issuers.filter((i) => aboveIpsMax((i.totalCr / ex.debtCr) * 100, limitPct)).map((i) => {
      const figures: F1Figures = {
        issuer: { key: i.key, label: i.label }, totalCr: i.totalCr, pctOfDebt: clean((i.totalCr / ex.debtCr) * 100), directCr: i.directCr, viaFundsCr: i.viaFundsCr,
        lines: new Set(i.via.map((v) => v.line)).size, debtCr: ex.debtCr, limitPct, sovereignCr: ex.sovereignCr, coverage: clean(coverage),
        ...(isLargestIssuerRow(det.d, i.label, (i.totalCr / ex.debtCr) * 100) ? {} : { notLargestRow: true as const }), ...(above > 1 ? { othersAbove: true as const } : {}),
      };
      return draft({
        subjects: [`company:${i.key}`], valueCr: i.totalCr, bookCr: book.cr, severity: shareSeverity(i.totalCr / book.cr), material: true, cls, coverage, figures,
        evidence: [derived(facts, `f1.${i.key}.pctOfDebt`, figures.pctOfDebt, 'pct', coverage), derived(facts, `f1.${i.key}.directCr`, i.directCr, 'cr'), derived(facts, `f1.${i.key}.viaFundsCr`, i.viaFundsCr, 'cr'), derived(facts, 'f1.limitPct', limitPct, 'pct')],
        rows: { companies: [{ key: i.key, label: i.label, via: i.via.map((v) => ({ fund: v.line, weightPct: v.weightPct, valueCr: v.valueCr })), totalCr: i.totalCr }] },
        guards,
      });
    });
    const hg = det.d.debt.kind === 'value' ? det.d.debt.v.highGradePctOfCredit : null;
    if (findings.length === 0 && hg !== null && hg >= PART2_DEFAULTS.positiveHighGradeMinPct && positiveAllowed(cls.cls)) {
      const top = ex.issuers[0];
      const figures: F1PositiveFigures = { largest: top ? { key: top.key, label: top.label, pctOfDebt: clean((top.totalCr / ex.debtCr) * 100) } : null, limitPct, highGradePctOfCredit: hg, debtCr: ex.debtCr, coverage: clean(coverage), ...(singleIssuerWithin(det.d) ? {} : { issuerRowNotWithin: true as const }),
        ...(top && isLargestIssuerRow(det.d, top.label, (top.totalCr / ex.debtCr) * 100) ? {} : { notLargestRow: true as const }) };
      findings.push(draft({ subjects: ['book:debt'], valueCr: ex.debtCr, bookCr: book.cr, severity: 'positive', material: true, cls, coverage, figures,
        evidence: [derived(facts, 'f1.highGradePctOfCredit', hg, 'pct'), derived(facts, 'f1.largestPctOfDebt', figures.largest?.pctOfDebt ?? 0, 'pct', coverage)], guards }));
    }
    if (findings.length === 0) return { kind: 'silent', reason: `no issuer is above ${limitPct}% of the debt` };
    return { kind: 'findings', findings };
  },
};
