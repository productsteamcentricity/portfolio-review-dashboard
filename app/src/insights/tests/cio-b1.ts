// CIO-B1 (new): one company through several wrappers. FRAMEWORK a: direct shares + the funds' company weights (fund value x
// weight) + debt of the company held through funds or directly (issuer weight x the debt sleeve), and the number of lines
// reaching it. Relevant when the company is at least 2% of the book and reached through at least two lines (a default
// awaiting the owner). One finding per company (the merge key of B1, C2 and F1: select.ts). Could mislead: a PMS or fund
// without a holdings statement is not looked through: its value is stated, never estimated (decision 6a), and the evidence
// class follows the coverage. Positive: no company at or above the IPS profile's single-stock limit after look-through.

import type { CioTest, DraftFinding, Guard } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { PAGE1_DEFAULTS, PART2_DEFAULTS } from '../defaults.ts';
import { draft, positiveAllowed } from '../draft.ts';
import { aboveIpsMax, detailOf, equityShareOf, exposures, profileOf, sumCr, type CompanyExposure } from '../exposure.ts';
import { absent, asOfOf, bookOf, clean, derived, shareSeverity } from '../shared.ts';

export type B1Figures = {
  company: { key: string; label: string }; totalCr: number; shareOfBook: number;
  directCr: number; viaFundsCr: number; viaDebtCr: number; lines: number; fundsHolding: number;
  /** Equity value whose companies are not known (a PMS without a statement, a share not in the reference), Crore. */
  notLookedThroughCr: number; coverage: number;
  /** The IPS profile's single-stock limit, percent, when a profile is given. */
  limitPct: number | null;
  /** W-201 round 2: the company's shares (direct and through funds) over the equity looked through, percent: the base the
   * single-stock limit is read on; and that equity, Crore. */
  pctOfEquity: number; equityCr: number;
  /** W-218: the base the share is read on (the equity looked through), under the key the evidence panel reads. */
  equityLtCr: number;
  /** Strictly above the single-stock limit on the equity base. */
  aboveLimit: boolean;
};
/** The positive: the largest company's shares (direct and through funds) against the equity looked through (W-201). */
export type B1PositiveFigures = { largest: { key: string; label: string; totalCr: number; shareOfBook: number; pctOfEquity: number } | null; equityCr: number; equityLtCr: number; limitPct: number; companies: number; notLookedThroughCr: number; coverage: number };

export const CIO_B1: CioTest = {
  id: 'CIO-B1', version: 1, section: 'risk', family: 'concentration',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const ex = exposures(facts, det.d);
    if (!(ex.equityEligibleCr > 0)) return { kind: 'missing', missing: [absent('equity lines', 'the scope holds no equity', 'NOT APPLICABLE')] };
    if (!(ex.equityCoveredCr > 0)) return { kind: 'missing', missing: [absent('funds[].companies', 'no equity line has a company list or a share identity')] };
    const coverage = ex.equityCoveredCr / ex.equityEligibleCr;
    const notLooked = sumCr(ex.equityNotLooked);
    const funds = new Map(facts.funds.map((f) => [f.key, f]));
    const asOfs = [...new Set(facts.funds.filter((f) => f.companies.kind === 'value').map((f) => asOfOf(f.companies, facts.asOf)))];
    const cls = evidenceClassOf({ coverage, asOfs, reviewAsOf: facts.asOf });
    const prof = profileOf(det.d);
    const limitPct = 'missing' in prof ? null : prof.p.singleStockPct;
    const guards: Guard[] = ex.equityNotLooked.length > 0 ? [{ code: 'not-looked-through', subjects: ex.equityNotLooked.map((x) => x.line), effect: 'noted' }] : [];
    if (ex.hedged.length > 0) guards.push({ code: 'hedged-net', subjects: ex.hedged.map((x) => x.line), effect: 'noted' });
    const p = PART2_DEFAULTS;
    // D238: a company counts from 5% of the book, or from 2% when a direct share or a debt route is one of its lines
    // (round 2: the direct or the debt route must itself be at least 0.5% of the book to open the 2% route); a company whose
    // shares are strictly above the single-stock limit on the equity looked through counts whatever its line count
    const routeMin = PAGE1_DEFAULTS.b1RouteMinShare * book.cr;
    const floorOf = (c: CompanyExposure): number => (c.directCr >= routeMin || c.viaDebtCr >= routeMin ? p.b1CompanyMinShare : PAGE1_DEFAULTS.b1CompanyFundsOnlyShare);
    // W-205 (D243.1, review item 3): the base is the scope's equity exposure and a company's share is the look-through's own
    // figure, as the IPS single-stock row reads them (a hybrid fund counts by its equity sleeve, not whole); without the
    // look-through's company series, the equity looked through here
    const ipsEq = equityShareOf(det.d);
    const equityBase = ipsEq ? ipsEq.exposureCr : ex.equityCoveredCr;
    const eqOf = (c: CompanyExposure): number => c.directCr + c.viaFundsCr;
    const pctEq = (c: CompanyExposure): number => {
      const own = ipsEq ? ipsEq.pctOf(c.key) : null;
      return own !== null ? clean(own) : equityBase > 0 ? clean((eqOf(c) / equityBase) * 100) : 0;
    };
    const above = (c: CompanyExposure): boolean => limitPct !== null && aboveIpsMax(pctEq(c), limitPct);
    const hits = ex.companies.filter((c) => above(c) || (c.totalCr / book.cr >= floorOf(c) && new Set(c.via.map((v) => v.line)).size >= p.b1MinLines));
    const findings: DraftFinding[] = hits.map((c: CompanyExposure) => {
      const lines = new Set(c.via.map((v) => v.line)).size;
      const figures: B1Figures = {
        company: { key: c.key, label: c.label }, totalCr: c.totalCr, shareOfBook: clean(c.totalCr / book.cr), directCr: c.directCr, viaFundsCr: c.viaFundsCr,
        viaDebtCr: c.viaDebtCr, lines, fundsHolding: c.via.filter((v) => v.route === 'fund').length, notLookedThroughCr: notLooked, coverage: clean(coverage), limitPct,
        pctOfEquity: pctEq(c), equityCr: clean(equityBase), equityLtCr: clean(equityBase), aboveLimit: above(c),
      };
      // round 2: a company inside the profile's limit is a supporting finding (off page 1), never "needs attention"
      const inside = limitPct !== null && !above(c);
      return draft({
        subjects: [`company:${c.key}`], valueCr: c.totalCr, bookCr: book.cr, severity: inside ? 'watch' : above(c) ? 'attention' : shareSeverity(c.totalCr / book.cr), material: !inside, cls, coverage, figures,
        evidence: [derived(facts, `b1.${c.key}.totalCr`, c.totalCr, 'cr', coverage), derived(facts, `b1.${c.key}.directCr`, c.directCr, 'cr'),
          derived(facts, `b1.${c.key}.viaFundsCr`, c.viaFundsCr, 'cr'), derived(facts, `b1.${c.key}.viaDebtCr`, c.viaDebtCr, 'cr'), derived(facts, `b1.${c.key}.lines`, lines, 'count')],
        rows: {
          companies: [{ key: c.key, label: c.label, via: c.via.map((v) => ({ fund: v.line, weightPct: v.weightPct, valueCr: v.valueCr })), totalCr: c.totalCr }],
          funds: [...new Set(c.via.filter((v) => funds.has(v.line)).map((v) => v.line))].map((k) => funds.get(k)!).map((f) => ({ key: f.key, label: f.label, valueCr: f.valueCr.kind === 'value' ? f.valueCr.v : 0, shareOfBookPct: clean(((f.valueCr.kind === 'value' ? f.valueCr.v : 0) / book.cr) * 100), category: f.category, fundHouse: f.fundHouse, passive: f.passive, hybrid: f.hybrid, product: f.product.kind === 'value' ? f.product.v : null })),
        },
        guards,
      });
    });
    // W-201 (review item 5): the positive is read on the IPS single-stock row's base, the equity looked through (a company's
    // shares, directly and through the funds, over that equity); never beside a B1 finding
    // W-205: the largest company is the IPS single-stock row's (the look-through's top company), with its figure
    const byEq = [...ex.companies].sort((a, b) => pctEq(b) - pctEq(a) || eqOf(b) - eqOf(a) || (a.key < b.key ? -1 : 1))[0] ?? null;
    const top = ipsEq?.top ?? null;
    const largest = top ? (ex.companies.find((c) => c.key === top.key) ?? { key: top.key, label: top.label, directCr: 0, viaFundsCr: top.cr, viaDebtCr: 0, totalCr: top.cr, via: [] }) : byEq;
    const pctOfEquity = top ? clean(top.pct) : largest && equityBase > 0 ? clean((eqOf(largest) / equityBase) * 100) : 0;
    if (limitPct !== null && positiveAllowed(cls.cls) && findings.length === 0 && !aboveIpsMax(pctOfEquity, limitPct)) {
      const figures: B1PositiveFigures = {
        largest: largest ? { key: largest.key, label: largest.label, totalCr: clean(top ? top.cr : eqOf(largest)), shareOfBook: clean((top ? top.cr : eqOf(largest)) / book.cr), pctOfEquity } : null,
        equityCr: clean(equityBase), equityLtCr: clean(equityBase), limitPct, companies: ex.companies.length, notLookedThroughCr: notLooked, coverage: clean(coverage),
      };
      findings.push(draft({
        subjects: ['book:companies'], valueCr: ex.equityCoveredCr, bookCr: book.cr, severity: 'positive', material: true, cls, coverage, figures,
        evidence: [derived(facts, 'b1.largestPctOfEquity', pctOfEquity, 'pct', coverage), derived(facts, 'b1.limitPct', limitPct, 'pct')],
        guards,
      }));
    }
    if (findings.length === 0) return { kind: 'silent', reason: `no company is ${p.b1CompanyMinShare * 100}% of the book through ${p.b1MinLines} or more lines` };
    return { kind: 'findings', findings };
  },
};
