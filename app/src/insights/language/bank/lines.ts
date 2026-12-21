// Clauses of the line-level findings: CIO-A4 (sub-scale positions), CIO-A5 (one scheme in both plans), CIO-A7 (one scheme
// through several distributors), CIO-H2 (total disclosed cost).

import type { InsightFinding } from '../../finding.ts';
import type { A4Figures } from '../../tests/cio-a4.ts';
import type { A5Figures } from '../../tests/cio-a5.ts';
import type { A7Figures } from '../../tests/cio-a7.ts';
import type { H2Figures } from '../../tests/cio-h2.ts';
import type { ClauseSet } from '../clauses.ts';
import { fundName } from '../format.ts';
import { guardOf, positive, rowNames } from './views.ts';

// ---------------------------------------------------------------------------------------------------------- CIO-A4

export type A4View = { lines: number; cr: number; share: number; floorPct: number; ticket: number; satellites: number | null; satCr: number };

export const A4_CLAUSES: ClauseSet<A4View> = {
  testId: 'CIO-A4', shape: 'share',
  view: (f) => {
    const x = f.figures as A4Figures;
    return { lines: x.lines, cr: x.linesCr, share: x.shareOfBook, floorPct: x.floorPct, ticket: x.ticketFloorCr, satellites: guardOf(f, 'satellite-not-clutter') ? positive(x.satellites) : null, satCr: x.satellitesCr };
  },
  names: () => [],
  headline: { kind: 'money', path: 'cr', label: 'in sub-scale lines' },
  claim: [
    { id: 'a4.c.hold', sentences: ['{count:lines} lines hold {money:cr} between them, {share:share} of the portfolio.'] },
    { id: 'a4.c.split', sentences: ['{money:cr}, {share:share} of the portfolio, is split across {count:lines} lines.'] },
    { id: 'a4.c.spread', sentences: ['{share:share} of the portfolio, {money:cr}, is spread over {count:lines} small lines.'] },
    { id: 'a4.c.carries', sentences: ['The portfolio carries {count:lines} lines below the size that moves its result, {money:cr} in all.'] },
  ],
  evidence: [
    { id: 'a4.e.under', sentences: ['Each sits under {sharepct:floorPct} of the portfolio or under {money:ticket}.'] },
  ],
  notes: [
    { id: 'a4.n.sat', guard: 'satellite-not-clutter', sentences: ['{count:satellites} satellite lines, {money:satCr}, are left out as deliberate holdings.'] },
  ],
  implication: [
    { id: 'a4.i.monitor', fits: (v) => v.lines >= 5, sentences: ['That is {count:lines} lines to monitor and report for {share:share} of the money.'] },
    { id: 'a4.i.none', sentences: ['No one of the {count:lines} is large enough on its own to change the result.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-A5

export type A5View = { scheme: string; regularCr: number; directCr: number };

export const A5_CLAUSES: ClauseSet<A5View> = {
  testId: 'CIO-A5', shape: 'pair',
  view: (f) => { const x = f.figures as A5Figures; return { scheme: fundName(x.scheme), regularCr: x.regularCr, directCr: x.directCr }; },
  names: (v) => [v.scheme],
  headline: { kind: 'money', path: 'regularCr', label: 'in the Regular plan' },
  claim: [
    { id: 'a5.c.both', sentences: ['{name:scheme} is held in both plans, as the scheme names state: {money:regularCr} in Regular and {money:directCr} in Direct.'] },
    { id: 'a5.c.sits', sentences: ['Going by the scheme names, {name:scheme} sits in both plans, {money:regularCr} Regular and {money:directCr} Direct.'] },
  ],
  implication: [
    { id: 'a5.i.ratio', sentences: ['The {money:regularCr} in Regular pays the higher ratio for the same portfolio the Direct units hold.'] },
    { id: 'a5.i.cost', sentences: ['Both lines own the same portfolio; only the {money:regularCr} in Regular carries the distribution cost.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-A7

export type A7View = { scheme: string; distributors: number; clients: number | null; cr: number; holdings: Array<{ valueCr: number; dist: string }>; names: string[] };

export const A7_CLAUSES: ClauseSet<A7View> = {
  testId: 'CIO-A7', shape: 'pair',
  view: (f: InsightFinding) => {
    const x = f.figures as A7Figures;
    return {
      scheme: fundName(x.scheme), distributors: x.distributors, clients: guardOf(f, 'joint-holders') ? x.clients : null, cr: x.schemeCr,
      holdings: f.rows.holdings.map((h) => ({ valueCr: h.valueCr, dist: h.distributor ?? 'a distributor not named' })), names: rowNames(f),
    };
  },
  names: (v) => [v.scheme, ...v.names],
  headline: { kind: 'money', path: 'cr', label: 'through several distributors' },
  items: { a7h: '{money:valueCr} through {name:dist}' },
  claim: [
    { id: 'a7.c.through', sentences: ['{name:scheme}, {money:cr}, is bought through {count:distributors} distributors[: {list:holdings:a7h}].'] },
    { id: 'a7.c.each', sentences: ['{count:distributors} distributors each hold part of {name:scheme}, {money:cr} in all[: {list:holdings:a7h}].'] },
  ],
  notes: [
    { id: 'a7.n.holders', guard: 'joint-holders', sentences: ['The holdings sit in {count:clients} names, so part of the split may follow the holders rather than the distributors.'] },
  ],
  implication: [
    { id: 'a7.i.neither', sentences: ['No single distributor\'s statement shows the full {money:cr} in {name:scheme}.'] },
    { id: 'a7.i.twice', sentences: ['The one exposure is reported under {count:distributors} relationships, and each statement shows only its part of {name:scheme}.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-H2

export type H2View = { rupees: number; priced: number; bpsOfPriced: number; bpsOfBook: number; base: number; noFee: number | null; unpriced: number | null; noFundFee: number | null };

export const H2_CLAUSES: ClauseSet<H2View> = {
  testId: 'CIO-H2', shape: 'cost',
  view: (f) => {
    const x = f.figures as H2Figures;
    return { rupees: x.rupeesPerYear, priced: x.pricedCr, bpsOfPriced: x.bpsOfPriced, bpsOfBook: x.bpsOfBook, base: x.baseCr, noFee: positive(x.noFeeOnFileCr), unpriced: positive(x.unpricedCr), noFundFee: positive(x.noFundFeeCr) };
  },
  names: () => [],
  headline: { kind: 'inr', path: 'rupees', label: 'disclosed fund costs a year' },
  claim: [
    { id: 'h2.c.come', fits: (v) => v.noFee === null && v.unpriced === null, sentences: ['Disclosed fund costs come to about {inr:rupees} a year, {bps:bpsOfBook} of the portfolio.'] },
    { id: 'h2.c.plan', fits: (v) => v.noFee === null && v.unpriced === null, sentences: ['At each holding\'s own plan, the funds cost about {inr:rupees} a year[, {bps:bpsOfBook} of the portfolio].'] },
    { id: 'h2.c.base', fits: (v) => v.noFee !== null || v.unpriced !== null, sentences: ['Disclosed fund costs come to about {inr:rupees} a year, {bps:bpsOfBook} where the fee is known.', 'The fees are known for {money:base} of the portfolio.'] },
  ],
  evidence: [
    { id: 'h2.e.priced', fits: (v) => Math.abs(v.priced - v.base) > 0.005, sentences: ['The figure is on the {money:priced} of funds with a ratio on file, at {bps:bpsOfPriced}.'] },
  ],
  notes: [
    { id: 'h2.n.nofee', guard: 'no-fee-on-file', sentences: ['{money:noFee} of PMS and AIF has no fee on file and is not in the total.'] },
    { id: 'h2.n.unpriced', sentences: ['{money:unpriced} of other funds has no ratio on file.'] },
    { id: 'h2.n.listed', sentences: ['{money:noFundFee} in listed shares and bonds carries no fund fee.'] },
  ],
  moderate: [
    { id: 'h2.m.cover', sentences: ['The total covers {share:coverage} of the fund money.'] },
  ],
  dataLimited: [
    { id: 'h2.d.confirm', sentences: ['With {share:coverage} of the fund money priced, the total is to be confirmed.'] },
  ],
};
