// CIO-A7 (rule bank CON-08): the same product bought through two or more distributors. FRAMEWORK a: a scheme across
// distributors; always relevant when found; one finding per scheme. Could mislead: joint holders (two clients, each with
// their own adviser): the number of clients is carried and the guard noted when more than one.

import type { CioTest, DraftFinding } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { HoldingFact } from '../facts.ts';
import { absent, bookOf, clean, derived, holdingRow, val, countMaterial } from '../shared.ts';

export type A7Figures = { scheme: string; distributors: number; clients: number; schemeCr: number };

export const CIO_A7: CioTest = {
  id: 'CIO-A7', version: 1, section: 'construction', family: 'same-job',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const withDist = facts.holdings.filter((h) => h.distributor !== null && h.distributor.trim() !== '' && val(h.valueCr) !== null);
    if (withDist.length === 0) return { kind: 'missing', missing: [absent('holdings[].distributor', 'no holding names its distributor')] };
    const by = new Map<string, HoldingFact[]>();
    for (const h of withDist) by.set(h.schemeKey, [...(by.get(h.schemeKey) ?? []), h]);
    const findings: DraftFinding[] = [];
    for (const k of [...by.keys()].sort()) {
      const hs = by.get(k)!.sort((a, b) => (a.id < b.id ? -1 : 1));
      const dists = new Set(hs.map((h) => h.distributor!.trim().toLowerCase()));
      if (dists.size < 2) continue;
      const clients = new Set(hs.map((h) => h.client ?? '')).size;
      const cr = clean(hs.reduce((t, h) => t + (val(h.valueCr) ?? 0), 0));
      const cls = evidenceClassOf({ coverage: 1, asOfs: [facts.asOf], reviewAsOf: facts.asOf });
      findings.push({
        subjects: hs.map((h) => h.id), affectedValueCr: cr, affectedShare: clean(cr / book.cr), severity: 'watch', material: countMaterial(cr, book.cr),
        evidenceClass: cls.cls, classWhy: cls.why, coverage: 1, figures: { scheme: hs[0]!.name, distributors: dists.size, clients, schemeCr: cr } satisfies A7Figures,
        evidence: [derived(facts, 'a7.scheme', k, 'label'), derived(facts, 'a7.distributors', dists.size, 'count'), derived(facts, 'a7.schemeCr', cr, 'cr')],
        rows: { funds: [], pairs: [], companies: [], holdings: hs.map((h) => holdingRow(h, book.cr)) },
        guards: clients > 1 ? [{ code: 'joint-holders', subjects: hs.map((h) => h.id), effect: 'noted' }] : [],
      });
    }
    if (findings.length === 0) return { kind: 'silent', reason: 'no scheme is bought through two distributors' };
    return { kind: 'findings', findings };
  },
};
