// CIO-G1 (new, W-208 stage 2): alternates fragmentation. FRAMEWORK a: the PMS and AIF lines of the book (a line is one
// strategy, all its holdings together), their value and share of the book, the average ticket, the managers (the fund
// house the base file names), and the lines now worth less than their product's SEBI minimum ticket (PMS Rs 50 lakh, AIF
// Rs 1 Cr: a line below it has been partly redeemed, distributed or marked down). Relevant from four lines (FRAMEWORK) that
// together hold at least 5% of the book (FRAMEWORK d, the AIF and PMS page): never on the count alone. No fee is read or
// assumed (the house rule). Could mislead (FRAMEWORK, "commitments not drawn"): an AIF's value is not its commitment; the
// undrawn part is in neither dashboard's data (caveat noted).

import type { CioTest, Stage2Caveat } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { STAGE2_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { bookOf, clean, derived, holdingRow, linesOf, shareSeverity } from '../shared.ts';

export type G1Line = { key: string; label: string; product: 'PMS' | 'AIF'; valueCr: number; manager: string | null; underTicket: boolean };
export type G1Figures = {
  lines: G1Line[]; count: number; totalCr: number; shareOfBook: number; averageTicketCr: number;
  managers: number; managerNotGiven: number;
  underTicketCr: number; underTicketLines: number;
  caveats: Stage2Caveat[];
};

export const CIO_G1: CioTest = {
  id: 'CIO-G1', version: 2, section: 'construction', family: 'alternates',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const d = STAGE2_DEFAULTS;
    const alt = linesOf(facts).filter((l) => l.valueCr > 0 && l.holdings.every((h) => h.product.kind === 'value' && (h.product.v === 'PMS' || h.product.v === 'AIF')));
    if (alt.length === 0) return { kind: 'silent', reason: 'the scope holds no PMS or AIF line' };
    const lines: G1Line[] = alt.map((l) => {
      const product = (l.holdings[0]!.product as { v: 'PMS' | 'AIF' }).v;
      const houses = [...new Set(l.holdings.map((h) => h.fundHouse).filter((x): x is string => x !== null && x.trim() !== ''))];
      return { key: l.key, label: l.label, product, valueCr: l.valueCr, manager: houses.length === 1 ? houses[0]! : houses.length > 1 ? houses.sort().join(' / ') : null,
        underTicket: l.valueCr < (product === 'PMS' ? d.g1PmsTicketCr : d.g1AifTicketCr) };
    });
    const totalCr = clean(lines.reduce((t, l) => t + l.valueCr, 0));
    const under = lines.filter((l) => l.underTicket);
    const figures: G1Figures = {
      lines, count: lines.length, totalCr, shareOfBook: clean(totalCr / book.cr), averageTicketCr: clean(totalCr / lines.length),
      managers: new Set(lines.map((l) => l.manager).filter((m) => m !== null)).size, managerNotGiven: lines.filter((l) => l.manager === null).length,
      underTicketCr: clean(under.reduce((t, l) => t + l.valueCr, 0)), underTicketLines: under.length,
      caveats: lines.some((l) => l.product === 'AIF') ? [{ code: 'commitment-not-drawn', subjects: lines.filter((l) => l.product === 'AIF').map((l) => l.key), effect: 'noted' }] : [],
    };
    if (lines.length < d.g1MinLines) return { kind: 'silent', reason: `${lines.length} PMS and AIF line(s), under ${d.g1MinLines}` };
    if (totalCr / book.cr < d.g1MinShare) return { kind: 'silent', reason: `the PMS and AIF lines hold under ${d.g1MinShare * 100}% of the book` };
    // round 2 (D252): moderate, never high: a line's kind and its ticket size are read from the product class and the name,
    // and the minimum ticket is the regulation's, not the line's own subscription record
    const cls = evidenceClassOf({ coverage: 1, asOfs: [], reviewAsOf: facts.asOf, proxies: ['the kind of line from its product class and name; the minimum ticket the regulation\'s'] });
    return {
      kind: 'findings', findings: [draft({
        subjects: lines.map((l) => l.key), valueCr: totalCr, bookCr: book.cr, severity: shareSeverity(totalCr / book.cr), material: true, cls, coverage: 1, figures,
        evidence: [derived(facts, 'g1.count', lines.length, 'count'), derived(facts, 'g1.totalCr', totalCr, 'cr'), derived(facts, 'g1.averageTicketCr', figures.averageTicketCr, 'cr'),
          derived(facts, 'g1.managers', figures.managers, 'count'), derived(facts, 'g1.underTicketCr', figures.underTicketCr, 'cr')],
        rows: { holdings: alt.flatMap((l) => l.holdings).map((h) => holdingRow(h, book.cr)) },
      })],
    };
  },
};
