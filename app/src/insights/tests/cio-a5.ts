// CIO-A5 (new): the same exposure twice, one scheme held in both plans. FRAMEWORK a: name key without plan; always relevant
// when found; one finding per scheme. Could mislead: the plan is read from the name, a proxy (class moderate). The ETF and
// the fund of funds that buys it needs the FoF map (B input): not in this test.

import type { CioTest, DraftFinding } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { HoldingFact } from '../facts.ts';
import { absent, bookOf, clean, derived, holdingRow, val, countMaterial } from '../shared.ts';

export type A5Figures = { scheme: string; regularCr: number; directCr: number; holdings: number };

const isMf = (h: HoldingFact): boolean => h.product.kind === 'value' && (h.product.v === 'MF' || h.product.v === 'SIF');

export const CIO_A5: CioTest = {
  id: 'CIO-A5', version: 1, section: 'cost', family: 'same-job',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const mf = facts.holdings.filter(isMf);
    if (mf.length === 0) return { kind: 'missing', missing: [absent('holdings', 'the scope holds no mutual fund', 'NOT APPLICABLE')] };
    const known = mf.filter((h) => h.plan.kind === 'value' && val(h.valueCr) !== null);
    if (known.length === 0) return { kind: 'missing', missing: [absent('holdings[].plan', 'no mutual-fund holding states its plan')] };
    const by = new Map<string, HoldingFact[]>();
    for (const h of known) by.set(h.schemeKey, [...(by.get(h.schemeKey) ?? []), h]);
    const findings: DraftFinding[] = [];
    for (const k of [...by.keys()].sort()) {
      const hs = by.get(k)!.sort((a, b) => (a.id < b.id ? -1 : 1));
      const sum = (p: string): number => clean(hs.filter((h) => h.plan.kind === 'value' && h.plan.v === p).reduce((t, h) => t + (val(h.valueCr) ?? 0), 0));
      const regularCr = sum('regular');
      const directCr = sum('direct');
      if (!(regularCr > 0 && directCr > 0)) continue;
      const cr = clean(regularCr + directCr);
      const cls = evidenceClassOf({ coverage: 1, asOfs: [facts.asOf], reviewAsOf: facts.asOf, proxies: ['plan read from the instrument name'] });
      const figures: A5Figures = { scheme: hs[0]!.name, regularCr, directCr, holdings: hs.length };
      findings.push({
        subjects: hs.map((h) => h.id), affectedValueCr: cr, affectedShare: clean(cr / book.cr), severity: 'watch', material: countMaterial(cr, book.cr),
        evidenceClass: cls.cls, classWhy: cls.why, coverage: 1, figures,
        evidence: [derived(facts, 'a5.scheme', k, 'label'), derived(facts, 'a5.regularCr', regularCr, 'cr'), derived(facts, 'a5.directCr', directCr, 'cr')],
        rows: { funds: [], pairs: [], companies: [], holdings: hs.map((h) => holdingRow(h, book.cr)) },
        guards: [{ code: 'plan-from-name', subjects: hs.map((h) => h.id), effect: 'noted' }],
      });
    }
    if (findings.length === 0) return { kind: 'silent', reason: 'no scheme is held in both plans' };
    return { kind: 'findings', findings };
  },
};
