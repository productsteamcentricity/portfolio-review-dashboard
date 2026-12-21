// Clauses of the PMS and AIF findings of stage 2 (W-208 round 3): CIO-G1 (the alternatives spread over many small lines)
// and CIO-G3 (closed funds still below cost after three years). A PMS or an AIF is a "strategy", never a "fund" (D237.6).
// A value below cost in a closed fund is stated with its age and XIRR; with no XIRR on file the distributions are unknown
// and the shortfall is to be confirmed, never called a loss.

import type { InsightFinding } from '../../finding.ts';
import type { G1Figures } from '../../tests/cio-g1.ts';
import type { G3Figures } from '../../tests/cio-g3.ts';
import { registerClauses, type ClauseSet } from '../clauses.ts';
import { fundName } from '../format.ts';
import { caveatsOf, named, namesOf, STAGE2_LABELS } from './stage2-common.ts';
import { positive } from './views.ts';

type Nm = Array<{ nm: string }>;
const s = (n: number, one: string, many: string): string => (n === 1 ? one : many);

// ---------------------------------------------------------------------------------------------------------- CIO-G1

export type G1View = {
  n: number; total: number; share: number; avg: number; kinds: string; managers: number | null; under: number | null; underCr: number | null; underAre: string;
  aif: boolean; lines: Nm; names: string[];
};

export const g1View = (f: InsightFinding): G1View => {
  const x = f.figures as unknown as G1Figures;
  const pms = x.lines.some((l) => l.product === 'PMS');
  const aif = x.lines.some((l) => l.product === 'AIF');
  const ls = [...x.lines].sort((a, b) => b.valueCr - a.valueCr || (a.key < b.key ? -1 : 1)).map((l) => fundName(l.label));
  return {
    n: x.count, total: x.totalCr, share: x.shareOfBook, avg: x.averageTicketCr, kinds: pms && aif ? 'PMS and AIF strategies' : pms ? 'PMS strategies' : 'AIF strategies',
    managers: x.managerNotGiven === 0 && x.managers > 0 ? x.managers : null, under: x.underTicketLines > 0 ? x.underTicketLines : null, underCr: positive(x.underTicketCr),
    underAre: s(x.underTicketLines, 'is', 'are'), aif, lines: named(ls), names: ls,
  };
};

export const G1_CLAUSES: ClauseSet<G1View> = {
  testId: 'CIO-G1', shape: 'count', view: g1View, names: (v) => v.names,
  headline: { kind: 'count', path: 'n', label: 'PMS and AIF lines' },
  items: { nm: '{name:nm}' },
  claim: [
    { id: 'g1.c.spread', sentences: ['{money:total}, {share:share} of the portfolio, is spread over {count:n} {text:kinds}[ run by {count:managers} managers].'] },
    { id: 'g1.c.ticket', sentences: ['{count:n} {text:kinds} hold {money:total} between them, {money:avg} a line on average.'] },
    { id: 'g1.c.sleeve', sentences: ['The alternatives sleeve, {money:total}, runs across {count:n} {text:kinds}, {money:avg} each on average.'] },
  ],
  evidence: [
    { id: 'g1.e.under', fits: (v) => v.under !== null, sentences: ['{count:under} of them, {money:underCr}, {text:underAre} below the minimum ticket a new investment in that product needs.'] },
  ],
  notes: [
    { id: 'g1.n.drawn', fits: (v) => v.aif, sentences: ['An AIF among the {count:n} lines counts at the money drawn so far; undrawn commitments are not in these figures.'] },
  ],
  implication: [
    { id: 'g1.i.move', sentences: ['None of the {count:n} is large enough on its own to move the portfolio, while each carries its own fees and reporting.'] },
  ],
  moderate: [
    { id: 'g1.m.kind', sentences: ['The {count:n} lines are classed from their product and name as reported; the minimum tickets are the regulator\'s.'] },
  ],
  discussion: [
    { id: 'g1.q.role', sentences: ['Does each of the {count:n} strategies hold a role the others do not?'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-G3

type Line = { name: string; years: number; value: number; inv: number; short: number; xirr: number | null; vintage: string };
export type G3View = {
  one: boolean; many: boolean; n: number; top: Line; lines: Nm; value: number; inv: number; short: number; noXirr: boolean;
  nPaid: number | null; paidAre: string; c3: Nm | null; c3Is: string; names: string[]; sh: number;
};

export const g3View = (f: InsightFinding): G3View => {
  const x = f.figures as unknown as G3Figures;
  const ls: Line[] = [...x.lines].sort((a, b) => b.shortfallCr - a.shortfallCr || (a.id < b.id ? -1 : 1))
    .map((l) => ({ name: fundName(l.name), years: l.yearsHeld, value: l.valueCr, inv: l.investedCr, short: l.shortfallCr, xirr: l.xirr, vintage: String(l.vintage) }));
  const cav = caveatsOf(f);
  const paid = cav.get('distributions-in-xirr')?.length ?? 0;
  const c3 = cav.get('cat3-open-ended');
  const c3n = c3 ? namesOf(f, c3) : [];
  return {
    one: ls.length === 1, many: ls.length > 1, n: ls.length, top: ls[0]!, lines: named(ls.map((l) => l.name)), value: x.valueCr, inv: x.investedCr, short: x.shortfallCr,
    noXirr: ls.every((l) => l.xirr === null), nPaid: paid > 0 ? paid : null, paidAre: s(paid, 'AIF below cost with a positive XIRR has paid money back and is', 'AIFs below cost with a positive XIRR have paid money back and are'),
    c3: c3n.length > 0 ? named(c3n) : null, c3Is: s(c3n.length, 'is a Category III strategy, open-ended, where value below cost is a market reading rather than an early stage of the fund\'s life', 'are Category III strategies, open-ended, where value below cost is a market reading rather than an early stage of the funds\' lives'),
    names: [...ls.map((l) => l.name), ...c3n], sh: f.affectedShare,
  };
};

export const G3_CLAUSES: ClauseSet<G3View> = {
  testId: 'CIO-G3', shape: 'gap', view: g3View, names: (v) => v.names,
  headline: { kind: 'money', path: 'short', label: 'below the money invested' },
  items: { nm: '{name:nm}' },
  claim: [
    { id: 'g3.c.worth', fits: (v) => v.one && !v.noXirr, sentences: ['{name:top.name}, held {ratio:top.years} years, is worth {money:top.value} against {money:top.inv} put in, with an XIRR of {sharepct:top.xirr}.'] },
    { id: 'g3.c.still', fits: (v) => v.one && !v.noXirr, sentences: ['After {ratio:top.years} years {name:top.name} is still {money:top.short} below the {money:top.inv} invested[, an XIRR of {sharepct:top.xirr}].'] },
    { id: 'g3.c.many', fits: (v) => v.many && !v.noXirr, sentences: ['{count:n} AIFs held three years or more, {list:lines:nm}, are worth {money:value} against {money:inv} invested, with XIRRs below zero.'] },
    { id: 'g3.c.below', fits: (v) => v.one && v.noXirr, sentences: ['{name:top.name} is valued {money:top.short} below the {money:top.inv} invested after {ratio:top.years} years.'] },
    { id: 'g3.c.belowmany', fits: (v) => v.many && v.noXirr, sentences: ['{list:lines:nm}, held three years or more, are valued {money:short} below the {money:inv} invested.'] },
  ],
  notes: [
    // W-208 round 4 (D257 3b): a line is named once in an item; after that it is "it", "this line" or "the n AIFs"
    { id: 'g3.n.vintage', fits: (v) => v.one, sentences: ['This line, {share:sh} of the portfolio, is dated from its first purchase in {text:top.vintage}.'] },
    { id: 'g3.n.vintages', fits: (v) => v.many, sentences: ['The {count:n} lines are dated from their first purchases on file.'] },
    { id: 'g3.n.paid', fits: (v) => v.nPaid !== null, sentences: ['{count:nPaid} {text:paidAre} left out.'] },
    { id: 'g3.n.cat3', fits: (v) => v.c3 !== null, sentences: ['{list:c3:nm} {text:c3Is}.'] },
  ],
  implication: [
    { id: 'g3.i.short', fits: (v) => !v.noXirr, sentences: ['That leaves {money:short} of the capital not yet back in value after three years or more.'] },
  ],
  discussion: [
    { id: 'g3.q.exits', fits: (v) => v.many, sentences: ['What do the latest reports of the {count:n} managers give as the path to exit?'] },
  ],
  dataLimited: [
    { id: 'g3.d.xirr', fits: (v) => v.one, sentences: ['With no XIRR on file its distributions are unknown, so whether the {money:top.value} it is worth is its whole return is to be confirmed.'] },
    { id: 'g3.d.xirrs', fits: (v) => v.many, sentences: ['With no XIRR on file the distributions of the {count:n} AIFs are unknown, so their shortfall is to be confirmed.'] },
  ],
};

export const ALTERNATES_CAVEAT_CLAUSES = {
  'commitment-not-drawn': 'g1.n.drawn', 'vintage-from-purchase': 'g3.n.vintage', 'distributions-in-xirr': 'g3.n.paid', 'cat3-open-ended': 'g3.n.cat3',
} as const;

STAGE2_LABELS['CIO-G1'] = {
  figures: {
    count: { label: 'PMS and AIF lines', base: 'the portfolio', source: 'holdings report', kind: 'count' },
    totalCr: { label: 'Value of the PMS and AIF lines', base: 'the portfolio', source: 'holdings report', kind: 'money' },
    averageTicketCr: { label: 'Value of a line, on average', base: 'the PMS and AIF lines', source: 'holdings report', kind: 'money' },
    managers: { label: 'Managers named', base: 'the PMS and AIF lines', source: 'holdings report', kind: 'count' },
    underTicketCr: { label: 'Value of the lines below the minimum ticket', base: 'the PMS and AIF lines', source: 'holdings report; the regulator\'s minimum tickets', kind: 'money' },
  },
};
STAGE2_LABELS['CIO-G3'] = {
  figures: {
    valueCr: { label: 'Value of the AIFs below cost after three years', base: 'the AIF lines', source: 'holdings report', kind: 'money' },
    investedCr: { label: 'Money invested in them', base: 'the AIF lines', source: 'IRR file', kind: 'money' },
    shortfallCr: { label: 'Value below the money invested', base: 'the AIF lines', source: 'holdings report and IRR file', kind: 'money' },
  },
  perSubject: [
    { suffix: 'xirr', label: (n) => `${n}: XIRR`, base: 'the client\'s own cash flows', source: 'IRR file', kind: 'sharepct' },
  ],
};

registerClauses(G1_CLAUSES);
registerClauses(G3_CLAUSES);
