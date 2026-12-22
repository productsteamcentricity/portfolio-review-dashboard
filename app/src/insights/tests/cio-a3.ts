// CIO-A3 (rule bank DIV-02): category stacking. FRAMEWORK a: equity funds and value per category; relevant when a category
// holds 3 or more funds, or 2 or more funds each above 10% of the equity funds' value. Evidence: the companies at least two
// of the category's funds hold. Could mislead: a category as written in the base file (free text) is read case and spaces
// ignored (guard noted).

import type { CioTest, DraftFinding } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { INSIGHT_DEFAULTS } from '../defaults.ts';
import { absent, asOfOf, bookOf, byValueThenKey, clean, companiesOf, derived, fundCr, fundRow, isEquityFund, sharedCompanies, countMaterial } from '../shared.ts';
import type { FundFact } from '../facts.ts';

export type A3Figures = {
  category: string; funds: number; categoryCr: number; shareOfEquityFunds: number;
  /** Funds of the category above 10% of the equity funds' value. */
  bigFunds: number;
  /** Companies held by two or more of the category's funds, and the funds with a list they are counted over. */
  sharedCompanies: number; fundsWithList: number;
};

export const categoryKey = (c: string | null): string | null => {
  const k = (c ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  return k === '' ? null : k;
};

/** The index a passive fund tracks, read from its name without the fund house, the wrapper and the plan words (the base
 * file has no index column): "HDFC NIFTY 50 Index Fund-Reg(G)" and "UTI Nifty 50 ETF" both read "nifty 50". */
export function indexKeyOf(f: FundFact): string {
  const house = (f.fundHouse ?? '').toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  return f.label.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[-&]/g, ' ').split(/\s+/)
    .filter((w) => w !== '' && !house.includes(w) && !/^(index|fund|funds|etf|fof|reg|regular|direct|growth|plan|option|idcw|the|of|tri)$/.test(w))
    .join(' ').trim();
}

export const CIO_A3: CioTest = {
  id: 'CIO-A3', version: 1, section: 'construction', family: 'same-job',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const eq = facts.funds.filter(isEquityFund);
    if (eq.length === 0) return { kind: 'missing', missing: [absent('funds', 'the scope holds no equity fund', 'NOT APPLICABLE')] };
    const withCat = eq.filter((f) => categoryKey(f.category) !== null);
    if (withCat.length === 0) return { kind: 'missing', missing: [absent('funds[].category', 'no equity fund has a category')] };
    const eqCr = eq.reduce((t, f) => t + fundCr(f), 0);
    const groups = new Map<string, FundFact[]>();
    // W-205 (review item 8): passive funds do the same job only when they track the same index: an index fund is grouped
    // with the funds of its index, never with an index fund of another index or with the active funds of its category
    for (const f of withCat) {
      const k = f.passive === true ? `${categoryKey(f.category)!}|index:${indexKeyOf(f)}` : categoryKey(f.category)!;
      groups.set(k, [...(groups.get(k) ?? []), f]);
    }
    const findings: DraftFinding[] = [];
    for (const k of [...groups.keys()].sort()) {
      const members = groups.get(k)!.sort(byValueThenKey);
      const big = members.filter((f) => eqCr > 0 && fundCr(f) / eqCr > INSIGHT_DEFAULTS.a3BigFundShareOfEquity).length;
      if (!(members.length >= INSIGHT_DEFAULTS.a3MinFunds || big >= 2)) continue;
      const cr = clean(members.reduce((t, f) => t + fundCr(f), 0));
      const listed = members.filter((f) => companiesOf(f) !== null);
      const shared = sharedCompanies(listed);
      const coverage = cr > 0 ? listed.reduce((t, f) => t + fundCr(f), 0) / cr : 0;
      const cls = evidenceClassOf({ coverage, asOfs: listed.map((f) => asOfOf(f.companies, facts.asOf)), reviewAsOf: facts.asOf });
      const figures: A3Figures = {
        category: members[0]!.category!.trim(), funds: members.length, categoryCr: cr, shareOfEquityFunds: clean(eqCr > 0 ? cr / eqCr : 0),
        bigFunds: big, sharedCompanies: shared.length, fundsWithList: listed.length,
      };
      const share = cr / book.cr;
      findings.push({
        subjects: members.map((f) => f.key), affectedValueCr: cr, affectedShare: clean(share), severity: share >= INSIGHT_DEFAULTS.attentionShare ? 'attention' : 'watch',
        material: countMaterial(cr, book.cr), evidenceClass: cls.cls, classWhy: cls.why, coverage: clean(coverage), figures,
        evidence: [
          derived(facts, 'a3.category', figures.category, 'label'), derived(facts, 'a3.funds', members.length, 'count'),
          derived(facts, 'a3.categoryCr', cr, 'cr'), derived(facts, 'a3.sharedCompanies', shared.length, 'count', coverage),
        ],
        rows: { funds: members.map((f) => fundRow(f, book.cr)), pairs: [], companies: shared.slice(0, INSIGHT_DEFAULTS.topCompanies), holdings: [] },
        guards: [{ code: 'category-as-written', subjects: members.map((f) => f.key), effect: 'noted' }],
      });
    }
    if (findings.length === 0) return { kind: 'silent', reason: 'no category holds three equity funds, or two funds each above a tenth of the equity funds' };
    return { kind: 'findings', findings };
  },
};
