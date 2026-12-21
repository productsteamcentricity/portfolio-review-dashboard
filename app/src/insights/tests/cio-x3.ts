// CIO-X3 (new): the basis of the review, as data for the basis page (FRAMEWORK d, "Basis and what is missing"; the owner's
// section 11). Always made when the book has a value: the look-through's coverage of each sleeve, the value no sleeve looks
// through (each holding with the engine's reasons), the value not priced for cost and with no fee on file (CIO-H2's own
// figures), the value without an XIRR, and the as-on date of every input with those older than a quarter. A fact that is
// not given is listed as not given (null with its reason), never 0. Supporting information: the basis page, never page 1.

import type { CioTest } from '../finding.ts';
import { CIO_H2, type H2Figures } from './cio-h2.ts';
import { INSIGHT_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { daysBetween } from '../../observations/framework.ts';
import type { Value } from '../../model/value.ts';
import { bookOf, clean, derived, val } from '../shared.ts';

export type X3Figures = {
  bookCr: number; asOf: string; holdings: number;
  equityCoverage: number | null; debtCoverage: number | null;
  notLookedThroughCr: number | null; notLookedThrough: Array<{ holdingId: string; cr: number | null; reasons: string[] }>;
  unpricedCr: number | null; noFeeOnFileCr: number | null;
  noXirrCr: number | null;
  dates: Array<{ fact: string; asOf: string | null }>;
  stale: string[];
  /** Facts not given, with the reason. */
  notGiven: Array<{ fact: string; reason: string }>;
};

const asOfIn = (v: Value<unknown>): string | null => (v.kind === 'value' ? v.prov.asOf ?? null : null);

export const CIO_X3: CioTest = {
  id: 'CIO-X3', version: 1, section: 'data', family: 'data',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const d = facts.detail;
    const notGiven: X3Figures['notGiven'] = [];
    const miss = (fact: string, v: Value<unknown> | undefined): void => { if (!v) notGiven.push({ fact, reason: 'the adapter gives no part-2 facts' }); else if (v.kind === 'missing') notGiven.push({ fact, reason: v.reason }); };
    miss('detail.equity', d?.equity); miss('detail.debt', d?.debt); miss('detail.notLookedThrough', d?.notLookedThrough); miss('detail.profile', d?.profile); miss('detail.sleeveReturns', d?.sleeveReturns);
    const h2 = CIO_H2.evaluate(facts);
    const h2f = h2.kind === 'findings' ? (h2.findings[0]!.figures as unknown as H2Figures) : null;
    if (h2.kind === 'missing') for (const m of h2.missing) notGiven.push({ fact: m.fact, reason: m.reason });
    const nlt = d && d.notLookedThrough.kind === 'value' ? d.notLookedThrough.v : null;
    let noXirr: number | null = null;
    if (d) noXirr = clean(facts.holdings.filter((h) => d.holdings[h.id]?.returns.xirr.kind !== 'value').reduce((t, h) => t + (val(h.valueCr) ?? 0), 0));
    const terAsOf = [...new Set(facts.funds.flatMap((f) => [asOfIn(f.ter.regular), asOfIn(f.ter.direct)]).filter((x): x is string => x !== null))].sort();
    const listAsOf = [...new Set(facts.funds.map((f) => asOfIn(f.companies)).filter((x): x is string => x !== null))].sort();
    const perfAsOf = [...new Set(facts.funds.map((f) => asOfIn(f.perf)).filter((x): x is string => x !== null))].sort();
    const dates: X3Figures['dates'] = [
      { fact: 'review', asOf: facts.asOf },
      ...listAsOf.map((a) => ({ fact: 'company lists', asOf: a })), ...terAsOf.map((a) => ({ fact: 'expense ratios', asOf: a })), ...perfAsOf.map((a) => ({ fact: 'fund returns', asOf: a })),
      { fact: 'equity look-through', asOf: d ? asOfIn(d.equity) : null }, { fact: 'debt look-through', asOf: d ? asOfIn(d.debt) : null }, { fact: 'IPS profile', asOf: d ? asOfIn(d.profile) : null },
    ];
    const stale = [...new Set(dates.filter((x) => x.asOf !== null && (daysBetween(x.asOf, facts.asOf) ?? 0) > INSIGHT_DEFAULTS.staleDays).map((x) => `${x.fact} ${x.asOf}`))];
    const figures: X3Figures = {
      bookCr: book.cr, asOf: facts.asOf, holdings: facts.holdings.length,
      equityCoverage: d && d.equity.kind === 'value' ? d.equity.v.coverage : null, debtCoverage: d && d.debt.kind === 'value' ? d.debt.v.coverage : null,
      notLookedThroughCr: nlt ? clean(nlt.reduce((t, x) => t + (x.cr ?? 0), 0)) : null, notLookedThrough: nlt ?? [],
      unpricedCr: h2f ? h2f.unpricedCr : null, noFeeOnFileCr: h2f ? h2f.noFeeOnFileCr : null, noXirrCr: noXirr, dates, stale, notGiven,
    };
    return {
      kind: 'findings', findings: [draft({
        subjects: ['book:basis'], valueCr: book.cr, bookCr: book.cr, severity: 'watch', material: false, cls: { cls: 'high', why: [] }, coverage: 1, figures,
        evidence: [derived(facts, 'x3.bookCr', book.cr, 'cr'), derived(facts, 'x3.notLookedThroughCr', figures.notLookedThroughCr ?? 'not given', figures.notLookedThroughCr === null ? 'label' : 'cr'),
          derived(facts, 'x3.unpricedCr', figures.unpricedCr ?? 'not given', figures.unpricedCr === null ? 'label' : 'cr')],
      })],
    };
  },
};
