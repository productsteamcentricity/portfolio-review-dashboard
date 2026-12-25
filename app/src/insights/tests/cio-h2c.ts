// CIO-H2C (the Moderator's D236, refined by D243.2 in W-205): the portfolio's cost read against the IPS profile's cost
// ceiling, carried as a fact. The figure is the one the IPS "Portfolio Cost" row prints (the adapter's IPS facts: the cost
// section's own computation, engine/cost.ts portfolioCost, on the plan the cost section has chosen, every distributor, the
// fees the cost section assumes for PMS and AIF), so the page and the table can never disagree on within or above. Its
// split is stated: the fees disclosed in the Expense Ratio file (or entered by the analyst) and the fee assumed for PMS and
// AIF, each in basis points of the book and on its value. An assumed fee is never presented as disclosed: a finding whose
// figure includes one is of class moderate ("partial data"). The rupees a year above the ceiling are the excess on the whole
// book (the row's base). Inside the ceiling: a positive with the same figures. Without the IPS facts (an adapter that gives
// none): CIO-H2's disclosed figure, as before. Without a profile: not evaluated, H2 stays supporting.

import type { CioTest } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { IpsCostFact } from '../facts.ts';
import { CIO_H2, type H2Figures } from './cio-h2.ts';
import { draft, positiveAllowed } from '../draft.ts';
import { detailOf, ipsOf, ipsRowOf, profileOf } from '../exposure.ts';
import { bookOf, clean, derived, RUPEES_PER_CR, rupeeTest } from '../shared.ts';

export type H2CFigures = H2Figures & {
  profile: string; ceilingBp: number; overBp: number; rupeesOverPerYear: number;
  /** W-205: the IPS cost row's figure and its split, when the adapter gives the IPS facts. */
  ips: (IpsCostFact & { assumedBp: number; assumedCr: number; breach: boolean;
    /** The assumed part as the page prints it: the row's whole basis points less the disclosed part's, so the two printed
     * parts add up to the printed row. */
    assumedBpShown: number }) | null;
};

export const CIO_H2C: CioTest = {
  id: 'CIO-H2C', version: 1, section: 'cost', family: 'cost',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const prof = profileOf(det.d);
    if ('missing' in prof) return { kind: 'missing', missing: [prof.missing] };
    const h2 = CIO_H2.evaluate(facts);
    if (h2.kind !== 'findings') return h2;
    const f = h2.findings[0]!;
    const x = f.figures as unknown as H2Figures;
    const ceiling = prof.p.costCeilingBp;
    const c = ipsOf(det.d)?.cost ?? null;
    const row = ipsRowOf(det.d, 'portCost');
    const ips: H2CFigures['ips'] = c ? {
      ...c, bp: clean(c.bp), disclosed: { bp: clean(c.disclosed.bp), cr: clean(c.disclosed.cr) }, assumed: c.assumed.map((a) => ({ ...a, cr: clean(a.cr), bp: clean(a.bp) })),
      assumedBp: clean(c.assumed.reduce((t, a) => t + a.bp, 0)), assumedBpShown: c.assumed.length > 0 ? Math.round(c.bp) - Math.round(c.disclosed.bp) : 0, assumedCr: clean(c.assumed.reduce((t, a) => t + a.cr, 0)), breach: row ? row.breach : c.bp > ceiling,
    } : null;
    // the IPS row's figure on the row's base (the value that has a ratio); without the IPS facts H2's disclosed figure on its own base
    const bp = ips ? ips.bp : x.bpsOfBook;
    const baseCr = ips ? ips.pricedCr : x.baseCr;
    // W-251 round 2 (D273): the row judges the cost at four decimals of a basis point; above the ceiling by less than four decimals
    // show (under 0.00005), the distance is the row's own (0.0001), so the amount above never prints as nil
    const exactOver = bp - ceiling;
    const overBp = clean(ips && row && row.breach && row.deviation !== null && row.deviation > 0 && exactOver < 0.00005 ? row.deviation : exactOver);
    const above = ips ? ips.breach : overBp > 0;
    const rupeesOver = clean(above && overBp > 0 ? (baseCr * RUPEES_PER_CR * overBp) / 1e4 : 0);
    const figures: H2CFigures = { ...x, profile: prof.p.profile, ceilingBp: ceiling, overBp, rupeesOverPerYear: rupeesOver, ips };
    // D243.2: a figure that carries an assumed fee is partial data, never stated as disclosed
    // with the IPS row's figure a PMS or AIF is priced at the assumed fee, so the coverage is the value with a fee (disclosed,
    // assumed, or none for shares and bonds) over the book; the funds with no ratio are what is missing
    const coverage = ips && ips.bookCr > 0 ? clean(Math.max(0, 1 - ips.blankCr / ips.bookCr)) : f.coverage;
    const own = ips ? evidenceClassOf({ coverage, asOfs: [], reviewAsOf: facts.asOf }) : { cls: f.evidenceClass, why: f.classWhy };
    const cls = ips && ips.assumedBp > 0 && own.cls === 'high'
      ? { cls: 'moderate' as const, why: ['the figure includes the fee the cost section assumes for PMS and AIF'] } : own;
    // W-218 (V-199 item 3): with the IPS row the item's figures are the row's own parts, each with the money its text prints
    // (disclosed, assumed, left out, not counted); H2's figures, on another base, are left out of it
    const parts = ips ? [derived(facts, 'h2c.disclosedCr', ips.disclosed.cr, 'cr'), ...(ips.assumedCr > 0 ? [derived(facts, 'h2c.assumedCr', ips.assumedCr, 'cr')] : []),
      ...((ips.nilFundCr ?? 0) > 0 ? [derived(facts, 'h2c.nilCr', clean(ips.nilFundCr!), 'cr')] : []),
      ...((ips.notCounted ?? []).reduce((t, a) => t + a.cr, 0) > 0 ? [derived(facts, 'h2c.notCountedCr', clean(ips.notCounted!.reduce((t, a) => t + a.cr, 0)), 'cr')] : [])] : [];
    const evidence = [...(ips ? parts : f.evidence), derived(facts, 'h2c.ceilingBp', ceiling, 'bp'), derived(facts, 'h2c.bp', bp, 'bp'), derived(facts, 'h2c.overBp', overBp, 'bp'), derived(facts, 'h2c.rupeesOverPerYear', rupeesOver, 'inr'),
      ...(ips ? [derived(facts, 'h2c.disclosedBp', ips.disclosed.bp, 'bp'), derived(facts, 'h2c.assumedBp', ips.assumedBp, 'bp')] : [])];
    const valueCr = ips ? ips.bookCr : x.pricedCr;
    if (above) {
      const t = rupeeTest(rupeesOver, book.cr);
      // W-205 (review item 12): under Needs attention only from Rs 10 lakh a year or 10 basis points of the book (D236.4)
      return { kind: 'findings', findings: [draft({ subjects: ['book:cost'], valueCr, bookCr: book.cr, severity: t.severity, material: t.severity === 'attention', cls, coverage, figures, evidence, rows: f.rows, guards: f.guards })] };
    }
    if (!positiveAllowed(cls.cls)) return { kind: 'silent', reason: 'inside the ceiling on a priced share too small for a positive' };
    return { kind: 'findings', findings: [draft({ subjects: ['book:cost'], valueCr, bookCr: book.cr, severity: 'positive', material: true, cls, coverage, figures, evidence, rows: f.rows, guards: f.guards })] };
  },
};
