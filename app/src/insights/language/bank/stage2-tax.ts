// Clauses of the timing and tax findings of stage 2 (W-208 round 3): CIO-X2 (recent money, a share of the money dated only,
// never of the portfolio) and CIO-X4 (the tax of acting on a finding that implies a redemption). X4 is never an item of its
// own (D255): x4Line gives the sentences a page attaches to the item whose action it prices. Its headline is the upper
// bound, "up to"; the lower figure is named word for word "base rates plus cess, before exemption and set-off, slab gains
// not included" and is never called a floor. No sentence asks for a sale: it prices one.

import type { InsightFinding } from '../../finding.ts';
import type { X2Figures } from '../../tests/cio-x2.ts';
import { X4_LOWER_IS, type X4Figures } from '../../tests/cio-x4.ts';
import { allFitting, registerClauses, type ClauseSet } from '../clauses.ts';
import type { RenderContext } from '../template.ts';
import { caveatsOf, houseRupees, named, namesOf, STAGE2_LABELS } from './stage2-common.ts';
import { positive } from './views.ts';
import { count } from '../format.ts';

type Nm = Array<{ nm: string }>;

// ---------------------------------------------------------------------------------------------------------- CIO-X2

export type X2View = { recent: number; base: number; share: number; dated: number; nShort: number | null; shortAre: string; datedShort: boolean; nRecent: number; recentWord: string };

export const x2View = (f: InsightFinding): X2View => {
  const x = f.figures as unknown as X2Figures;
  return {
    recent: x.recentInvestedCr, base: x.baseInvestedCr, share: x.recentShareOfDated, dated: x.datedValueShareOfBook,
    nShort: x.shortRecords.length > 0 ? x.shortRecords.length : null, shortAre: x.shortRecords.length === 1 ? 'holding under a year old quotes' : 'holdings under a year old quote',
    datedShort: x.datedValueShareOfBook < 0.995, nRecent: x.recentHoldings, recentWord: x.recentHoldings === 1 ? 'holding' : 'holdings',
  };
};

export const X2_CLAUSES: ClauseSet<X2View> = {
  testId: 'CIO-X2', shape: 'share', view: x2View, names: () => [],
  headline: { kind: 'share', path: 'share', label: 'of the money dated invested within a year' },
  claim: [
    { id: 'x2.c.dated', sentences: ['At least {share:share} of the money dated, {money:recent} of {money:base}, went in within the last year.'] },
    { id: 'x2.c.months', sentences: ['Of the {money:base} invested with a purchase date on file, at least {share:share} was put in during the last twelve months.'] },
  ],
  evidence: [
    { id: 'x2.e.short', fits: (v) => v.nShort !== null, sentences: ['{count:nShort} {text:shortAre} an annual XIRR on less than a year of money.'] },
  ],
  notes: [
    { id: 'x2.n.first', sentences: ['Merged folios carry their first date and top-ups their folio\'s date, so more of the money than these {count:nRecent} {text:recentWord} may be recent.'] },
  ],
  implication: [
    { id: 'x2.i.returns', sentences: ['Returns on the {money:recent} put in this year say little yet about the funds that hold it.'] },
  ],
  dataLimited: [
    { id: 'x2.d.dated', sentences: ['Purchase dates are on file for money worth {share:dated} of the portfolio, so the share of recent money holds only for the money dated and is to be confirmed.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-X4

export type X4View = {
  lines: Nm; one: boolean; value: number; upper: number; upperShare: number; lower: number | null; lowerIs: string; fy: string;
  slab: number | null; losses: number | null; fundLevel: number | null; unsplit: number | null; covered: number; names: string[];
  /** The item the line is attached to already names these lines: it says "these" instead of listing them again. */
  inItem: boolean; these: string; n: number; linesWord: string;
  /** W-217 (V-198 finding 8): the lots split the whole value named; else the claim names the part they split ("up to" is said
   * of that part only) and the rest, which is in neither figure. */
  full: boolean; splitCr: number; rest: number;
};

export const x4View = (f: InsightFinding, inItem = false): X4View => {
  const x = f.figures as unknown as X4Figures;
  const ns = namesOf(f, f.subjects);
  return {
    inItem, n: ns.length, linesWord: ns.length === 1 ? 'line' : 'lines', these: ns.length === 1 ? 'the holding' : `these ${count(ns.length)} holdings`,
    lines: named(ns), one: ns.length === 1, value: x.valueCr, upper: houseRupees(x.upperTax), upperShare: x.upperShareOfValue, lower: positive(x.lowerTax) === null ? null : houseRupees(x.lowerTax), lowerIs: X4_LOWER_IS,
    fy: `${x.fy}-${String((x.fy + 1) % 100).padStart(2, '0')}`, slab: positive(x.slabGain), losses: positive(-x.lossesAvailable), fundLevel: positive(x.fundLevelGain),
    unsplit: positive(x.unsplitCr + x.noLotsCr), covered: x.coverage, names: ns,
    full: positive(x.unsplitCr + x.noLotsCr) === null, splitCr: x.valueCr - x.unsplitCr - x.noLotsCr, rest: x.unsplitCr + x.noLotsCr,
  };
};

export const X4_CLAUSES: ClauseSet<X4View> = {
  testId: 'CIO-X4', shape: 'cost', view: x4View, names: (v) => v.names,
  headline: { kind: 'inr', path: 'upper', label: 'tax on redemption, up to' },
  items: { nm: '{name:nm}' },
  claim: [
    { id: 'x4.c.upto', fits: (v) => !v.inItem && v.full, sentences: ['Redeeming {list:lines:nm}, {money:value}, would realise tax of up to {inr:upper}, {share:upperShare} of the value redeemed.'] },
    { id: 'x4.c.cost', fits: (v) => !v.inItem && v.full, sentences: ['On redemption, the {money:value} in {list:lines:nm} would bear tax of up to {inr:upper}, {share:upperShare} of the amount redeemed.'] },
    { id: 'x4.c.these', fits: (v) => v.inItem && v.full, sentences: ['Redeeming {text:these} would realise tax of up to {inr:upper}, {share:upperShare} of the value redeemed.'] },
    { id: 'x4.c.acting', fits: (v) => v.inItem && v.full, sentences: ['The tax of acting on {text:these} is up to {inr:upper}, {share:upperShare} of the amount redeemed.'] },
    // W-217: the lots split only part of the value: the claim names that part, and "up to" is of it alone
    { id: 'x4.c.part', fits: (v) => !v.inItem && !v.full, sentences: ['Redeeming {list:lines:nm}, {money:value}, would realise tax of up to {inr:upper} on the {money:splitCr} of it whose lots the IRR file splits; the other {money:rest} is not priced.'] },
    { id: 'x4.c.partThese', fits: (v) => v.inItem && !v.full, sentences: ['Redeeming {text:these} would realise tax of up to {inr:upper} on the {money:splitCr} whose lots the IRR file splits; the other {money:rest} is not priced.'] },
  ],
  evidence: [
    { id: 'x4.e.lower', fits: (v) => v.lower !== null, sentences: ['At {text:lowerIs}, it is about {inr:lower}, on the {text:fy} rates and the tax lots of the IRR file.'] },
    { id: 'x4.e.year', fits: (v) => v.lower === null, sentences: ['The figure uses the {text:fy} rates with surcharge and cess, on the tax lots of {count:n} {text:linesWord}.'] },
  ],
  notes: [
    { id: 'x4.n.slab', fits: (v) => v.slab !== null, sentences: ['The {inr:slab} of gains taxed at the slab is priced at the highest slab rate with its surcharge and cess.'] },
    { id: 'x4.n.losses', fits: (v) => v.losses !== null, sentences: ['Losses of {inr:losses} on the same lines are available for set-off and are not netted.'] },
    { id: 'x4.n.fund', fits: (v) => v.fundLevel !== null, sentences: ['{inr:fundLevel} of gain sits in a Category III AIF and is taxed in the fund, not on redemption.'] },
    { id: 'x4.n.lots', fits: (v) => v.unsplit !== null && v.full, sentences: ['{money:unsplit} of the value has lots the IRR file does not split, so its gain is in neither figure.'] },
  ],
  dataLimited: [
    { id: 'x4.d.lots', sentences: ['The tax lots split {share:covered} of the {money:value} named, so the tax of acting on it is to be confirmed.'] },
  ],
};

export const TAX_CAVEAT_CLAUSES = {
  'purchase-first-row': 'x2.n.first', 'top-ups-unseen': 'x2.n.first',
  'exemption-not-applied': 'x4.e.lower', 'slab-rate-not-on-file': 'x4.n.slab', 'lots-not-split': 'x4.n.lots',
} as const;

/** The sentences a page attaches to the item whose action X4 prices (never an item of its own): the upper bound, the lower
 * figure by its name, and the notes that change the reading (slab, losses, fund-level gain, lots not split). A data-limited
 * X4 gives its one sentence. */
export function x4Line(f: InsightFinding, seedPick = 0, inItem = false): { sentences: string[]; names: string[] } {
  const v = x4View(f, inItem);
  const ctx: RenderContext = { items: X4_CLAUSES.items ?? {}, names: v.names };
  if (f.evidenceClass === 'data-limited') {
    const d = allFitting(X4_CLAUSES.dataLimited, { ...v, cls: f.evidenceClass, coverage: f.coverage, affectedShare: f.affectedShare, affectedCr: f.affectedValueCr }, ctx);
    return { sentences: d.slice(0, 1).flatMap((c) => c.sentences.map((r) => r.text)), names: v.names };
  }
  const full = { ...v, cls: f.evidenceClass, coverage: f.coverage, affectedShare: f.affectedShare, affectedCr: f.affectedValueCr };
  const claims = allFitting(X4_CLAUSES.claim, full, ctx);
  const claim = claims[seedPick % Math.max(1, claims.length)];
  const ev = allFitting(X4_CLAUSES.evidence, full, ctx)[0];
  const notes = allFitting(X4_CLAUSES.notes, full, ctx);
  return { sentences: [claim, ev, ...notes].filter((c) => c !== undefined).flatMap((c) => c!.sentences.map((r) => r.text)), names: v.names };
}

STAGE2_LABELS['CIO-X2'] = {
  figures: {
    baseInvestedCr: { label: 'Money invested with a purchase date on file', base: 'the holdings with a purchase date', source: 'purchase dates in the base file', kind: 'money' },
    recentInvestedCr: { label: 'Of it, invested within the last year', base: 'the holdings with a purchase date', source: 'purchase dates in the base file', kind: 'money' },
    recentShareOfDated: { label: 'Share of the money dated invested within the last year, at least', base: 'the money with a purchase date', source: 'purchase dates in the base file', kind: 'share' },
  },
};
const lots = 'tax lots from the IRR file; the year\'s tax rates';
STAGE2_LABELS['CIO-X4'] = {
  figures: {
    upperTax: { label: 'Tax on redemption, up to', base: 'the lines named for a redemption', source: lots, kind: 'inr' },
    lowerTax: { label: `Tax at ${X4_LOWER_IS}`, base: 'the lines named for a redemption', source: lots, kind: 'inr' },
    slabGain: { label: 'Gains taxed at the slab, priced at the highest slab rate', base: 'the lines named for a redemption', source: lots, kind: 'inr' },
    lossesAvailable: { label: 'Losses available for set-off, not netted', base: 'the lines named for a redemption', source: lots, kind: 'inrAbs' },
    valueCr: { label: 'Value of the lines named for a redemption', base: 'the portfolio', source: 'holdings report', kind: 'money' },
    fy: { label: 'Tax year of the rates', base: 'the valuation date', source: 'tax rules', kind: 'fy' },
  },
};

registerClauses(X2_CLAUSES);
registerClauses(X4_CLAUSES);
