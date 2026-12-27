// CIO-A1 (rule bank DIV-01): many funds, few companies. FRAMEWORK a: positions over distinct companies of the whole equity
// look-through (CR-0036) and the effective number of funds; relevant when the ratio is at least D-030's multiplicity flag (2) and equity funds hold
// at least 20% of the book. Could mislead: index funds inflate positions (guard: the equity funds' ratio without them is carried; if it
// falls under the flag the finding is downgraded to watch); coverage.

import type { CioTest, Guard } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { D030, INSIGHT_DEFAULTS } from '../defaults.ts';
import {
  absent, asOfOf, bookOf, byValueThenKey, clean, companiesOf, derived, effectiveNumber, fundCr, fundRow, isEquityFund, missingFact,
  positionsOf, sharedCompanies,
} from '../shared.ts';

export type A1Figures = {
  /** Equity funds held, and those with a company list (the base of the ratio). */
  equityFunds: number; fundsWithList: number;
  positions: number; distinctCompanies: number;
  /** Positions per distinct company. */
  perCompany: number;
  /** The same without index funds; null when no active fund has a list. */
  perCompanyActive: number | null;
  /** 1 / sum of squared weights over the equity funds with a list. */
  effectiveFunds: number;
  equityFundsCr: number; equityFundShareOfBook: number;
};

export const CIO_A1: CioTest = {
  id: 'CIO-A1', version: 1, section: 'construction', family: 'same-job',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const eq = facts.funds.filter(isEquityFund).sort(byValueThenKey);
    if (eq.length === 0) return { kind: 'missing', missing: [absent('funds', 'the scope holds no equity fund', 'NOT APPLICABLE')] };
    const listed = eq.filter((f) => companiesOf(f) !== null && f.valueCr.kind === 'value');
    if (listed.length === 0) {
      const gap = eq.find((f) => f.companies.kind === 'missing');
      return { kind: 'missing', missing: [absent('funds[].companies', `no equity fund has a company list${gap && gap.companies.kind === 'missing' ? ` (${gap.companies.reason})` : ''}`)] };
    }
    // CR-0036: the portfolio's own count, the equity look-through's, so every page and slide states one pair of figures
    if (facts.equityPositions.kind === 'missing') return { kind: 'missing', missing: [missingFact('equityPositions', facts.equityPositions)] };
    const { total: positions, unique: distinct } = facts.equityPositions.v;
    if (distinct === 0) return { kind: 'missing', missing: [absent('funds[].companies', 'the company lists name no company')] };
    const perCompany = clean(positions / distinct);
    const active = listed.filter((f) => f.passive !== true);
    const pa = positionsOf(active);
    const perCompanyActive = pa.distinct > 0 ? clean(pa.positions / pa.distinct) : null;
    const eqCr = clean(eq.reduce((t, f) => t + fundCr(f), 0));
    const listedCr = clean(listed.reduce((t, f) => t + fundCr(f), 0));
    const share = eqCr / book.cr;
    const effectiveFunds = effectiveNumber(listed.map(fundCr)) ?? 0;
    if (perCompany < D030.multiplicityFlag) return { kind: 'silent', reason: `positions per company ${perCompany} is under ${D030.multiplicityFlag}` };
    if (share < INSIGHT_DEFAULTS.a1EquityFundMinShare) return { kind: 'silent', reason: `equity funds are ${clean(share)} of the book, under ${INSIGHT_DEFAULTS.a1EquityFundMinShare}` };
    const guards: Guard[] = [];
    const index = listed.filter((f) => f.passive === true).map((f) => f.key);
    let severity: 'watch' | 'attention' = perCompany >= D030.multiplicityHeadline ? 'attention' : 'watch';
    if (index.length > 0) {
      const down = perCompanyActive === null || perCompanyActive < D030.multiplicityFlag;
      guards.push({ code: 'index-inflates', subjects: index, effect: down ? 'downgraded' : 'noted' });
      if (down) severity = 'watch';
    }
    const coverage = eqCr > 0 ? listedCr / eqCr : 0;
    const cls = evidenceClassOf({ coverage, asOfs: listed.map((f) => asOfOf(f.companies, facts.asOf)), reviewAsOf: facts.asOf });
    const figures: A1Figures = {
      equityFunds: eq.length, fundsWithList: listed.length, positions, distinctCompanies: distinct, perCompany, perCompanyActive,
      effectiveFunds, equityFundsCr: eqCr, equityFundShareOfBook: clean(share),
    };
    return {
      kind: 'findings', findings: [{
        subjects: listed.map((f) => f.key), affectedValueCr: listedCr, affectedShare: clean(listedCr / book.cr), severity, material: true,
        evidenceClass: cls.cls, classWhy: cls.why, coverage: clean(coverage), figures,
        evidence: [
          derived(facts, 'a1.positions', positions, 'count', coverage), derived(facts, 'a1.distinctCompanies', distinct, 'count', coverage),
          derived(facts, 'a1.perCompany', perCompany, 'ratio', coverage), derived(facts, 'a1.effectiveFunds', effectiveFunds, 'ratio'),
          derived(facts, 'a1.equityFundsCr', eqCr, 'cr'),
          // W-218 (V-199 item 9): the money and the count the text prints, the equity funds with a holdings list
          derived(facts, 'a1.listedCr', listedCr, 'cr'), derived(facts, 'a1.fundsWithList', listed.length, 'count'),
        ],
        rows: { funds: listed.map((f) => fundRow(f, book.cr)), pairs: [], companies: sharedCompanies(listed).slice(0, INSIGHT_DEFAULTS.topCompanies), holdings: [] },
        guards,
      }],
    };
  },
};
