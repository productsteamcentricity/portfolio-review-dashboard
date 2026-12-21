// Clauses of the "same job" family: CIO-A1 (many funds, few companies), CIO-A2 (overlap cluster), CIO-A3 (category
// stacking), CIO-H1 (Regular-plan cost). Merged, A1 is the parent: its claim, the children's evidence as one list, one
// implication. Bands that pick a phrasing (positions per company 2.5 and 3.0; a close pair at 70%) are presentational
// choices of the worker, not thresholds of a finding: D-030's 2.5 is the headline level of the test itself.

import type { InsightFinding } from '../../finding.ts';
import type { A1Figures } from '../../tests/cio-a1.ts';
import type { A2Figures } from '../../tests/cio-a2.ts';
import type { A3Figures } from '../../tests/cio-a3.ts';
import type { H1Figures } from '../../tests/cio-h1.ts';
import type { ClauseSet, Kids, Phrasing } from '../clauses.ts';
import { categoryName, fundName, roundTo } from '../format.ts';
import { guardOf, labelOf, positive, rowNames, vehicleNoun } from './views.ts';

// ---------------------------------------------------------------------------------------------------------- CIO-A1

export type A1View = {
  listed: number; funds: number; positions: number; companies: number; per: number; perActive: number | null; cr: number;
  indexFunds: boolean; hybrids: number | null; names: string[];
  /** Without the index funds the printed figure is lower (a comparison of the two figures as printed). */
  indexLowers: boolean;
  /** W-223: the companies are few against the positions: each is held, on average (the repetition ratio), in at least half
   * of the funds, so the funds together reach at most twice the companies one fund holds on average. "only N companies"
   * is said only then (book 1's 483 companies behind 22 funds, 3.3 positions a company, are not "only"). */
  few: boolean;
};

const a1View = (f: InsightFinding): A1View => {
  const x = f.figures as A1Figures;
  const hyb = guardOf(f, 'hybrid-excluded');
  return {
    listed: x.fundsWithList, funds: x.equityFunds, positions: x.positions, companies: x.distinctCompanies, per: x.perCompany,
    perActive: x.perCompanyActive, cr: f.affectedValueCr, indexFunds: guardOf(f, 'index-inflates') !== undefined, few: x.perCompany * 2 >= x.fundsWithList,
    hybrids: hyb ? hyb.subjects.length : null, names: rowNames(f),
    indexLowers: x.perCompanyActive !== null && roundTo(x.perCompanyActive, 1) < roundTo(x.perCompany, 1),
  };
};

const vh = (v: { per: number }): boolean => v.per >= 3;
/** A merged paragraph whose largest category holds most of the equity fund money (0.6, presentational). */
const marketOnly = (v: Partial<Kids>): boolean => v.children?.a2?.sameMarketOnly === true;
const bigCategory = (v: Partial<Kids>): boolean => ((v.children?.a3?.shareEq as number | undefined) ?? 0) >= 0.6;
const hi = (v: { per: number }): boolean => v.per >= 2.5;

const A1_IMPLICATIONS = [
  { id: 'a1.i.over', fits: vh, sentences: ['Each company is held {ratio:per} times over, so the {count:listed} schemes add fee lines faster than they add companies.'] },
  { id: 'a1.i.less', fits: (v: A1View) => hi(v) && !vh(v), sentences: ['With each company held {ratio:per} times on average, the {count:listed} schemes give less spread than their number suggests, each with its own fee.'] },
  { id: 'a1.i.wider', fits: (v: A1View) => !hi(v), sentences: ['At {ratio:per} positions a company, the count of {count:listed} schemes overstates how widely the {money:cr} is spread.'] },
];

export const A1_CLAUSES: ClauseSet<A1View> = {
  testId: 'CIO-A1', shape: 'count', view: a1View, names: (v) => v.names,
  headline: { kind: 'ratio', path: 'per', label: 'positions per company' },
  claim: [
    { id: 'a1.c.own', fits: (v) => hi(v) && v.few, sentences: ['{count:listed} equity funds holding {money:cr} own {count:positions} positions in only {count:companies} companies.'] },
    { id: 'a1.c.down', fits: hi, sentences: ['{money:cr} across {count:listed} equity funds comes down to {count:companies} companies, held through {count:positions} positions.'] },
    { id: 'a1.c.but', fits: (v) => hi(v) && v.few, sentences: ['The {count:listed} equity funds, {money:cr} between them, hold {count:positions} positions but only {count:companies} different companies.'] },
    { id: 'a1.c.behind', fits: (v) => hi(v) && v.few, sentences: ['Behind {count:listed} equity funds and {money:cr} sit only {count:companies} companies, bought {count:positions} times between them.'] },
    { id: 'a1.c.reach', fits: (v) => !hi(v) || !v.few, sentences: ['{count:listed} equity funds holding {money:cr} reach {count:companies} companies through {count:positions} positions.'] },
    // W-223: one more plain phrasing for companies that are not few, so books of that kind do not all open alike
    { id: 'a1.c.through', fits: (v) => hi(v) && !v.few, sentences: ['{count:listed} equity funds hold {money:cr} through {count:positions} positions in {count:companies} companies.'] },
    { id: 'a1.c.twice', fits: (v) => !hi(v) || !v.few, sentences: ['{money:cr} sits in {count:listed} equity funds whose {count:positions} positions come to {count:companies} companies.'] },
  ],
  evidence: [
    { id: 'a1.e.held', sentences: ['On average a company sits in {ratio:per} of the funds.'] },
    { id: 'a1.e.each', sentences: ['Each company is bought {ratio:per} times on average.'] },
  ],
  notes: [
    { id: 'a1.n.indexpair', guard: 'index-inflates', fits: (v) => v.indexLowers && ((v as Partial<Kids>).children?.a2?.indexPairs as number | null | undefined ?? 0) > 1 && (v as Partial<Kids>).children?.a2?.sameMarketOnly === false, sentences: ['Index funds account for part of it: without them a company is held {ratio:perActive} times, and {count:children.a2.indexPairs} of the close pairs set an index fund against an active one, the same market rather than two active fees.'] },
    { id: 'a1.n.indexstill', guard: 'index-inflates', fits: (v) => v.perActive !== null && !v.indexLowers, sentences: ['The index funds do not explain it: without them a company is still held {ratio:perActive} times.'] },
    { id: 'a1.n.index', guard: 'index-inflates', fits: (v) => v.indexLowers, sentences: ['Index funds account for part of the repetition: without them a company is held {ratio:perActive} times.'] },
    { id: 'a1.n.index2', guard: 'index-inflates', fits: (v) => v.perActive === null, sentences: ['Index funds account for part of the repetition across the {count:listed} funds.'] },
    { id: 'a1.n.hybrid', guard: 'hybrid-excluded', sentences: ['{count:hybrids} hybrid funds are left out of the count, their equity being only part of each fund.'] },
  ],
  moderate: [
    { id: 'a1.m.cover', sentences: ['The count is on the {count:listed} of {count:funds} equity funds looked through, {share:coverage} of their value.'] },
  ],
  implication: A1_IMPLICATIONS,
  parent: {
    lead: [
      { id: 'sj.l.close', fits: (v) => !marketOnly(v) && (v.children.a2?.maxPair as number | undefined ?? 0) >= 70, sentences: ['The overlap is close: '] },
      { id: 'sj.l.bear', fits: (v) => !marketOnly(v), sentences: ['The holdings bear this out: '] },
      { id: 'sj.l.detail', fits: (v) => !marketOnly(v), sentences: ['The detail confirms it: '] },
      { id: 'sj.l.market', fits: marketOnly, sentences: ['Much of the overlap is the market itself: '] },
    ],
    implication: [
      { id: 'sj.i.category', fits: bigCategory, sentences: ['With {share:children.a3.shareEq} of the equity fund money in {name:children.a3.category}, the {count:listed} schemes are closer to one {name:children.a3.category} position than to {count:listed} separate choices.'] },
      ...A1_IMPLICATIONS.map((p): Phrasing<A1View & Kids> => ({ ...p, id: p.id.replace('a1.', 'sj.'), fits: (v) => p.fits(v) && !bigCategory(v) })),
      { id: 'sj.i.effect', fits: (v) => hi(v) && !v.indexFunds && !bigCategory(v), sentences: ['In effect the {money:cr} holds the same {count:companies} companies {ratio:per} times over and pays a separate manager each time.'] },
    ],
    discussion: [
      { id: 'sj.d.few', sentences: ['The question is how few of the {count:listed} funds would hold the same {count:companies} companies.'] },
      { id: 'sj.d.lack', sentences: ['Which of the {count:listed} funds holds companies the others lack is the question for the fund pages.'] },
    ],
  },
};

// ---------------------------------------------------------------------------------------------------------- CIO-A2

export type A2View = {
  funds: number; pairsInCluster: number; pairsAtBand: number; band: number; maxPair: number; hub: string; hubMean: number; cr: number;
  allAtBand: boolean; indexPairs: number | null; hybridPairs: number | null; sameMarketOnly: boolean; indexOnly: boolean; names: string[];
  /** D237.6: what the members are called: a PMS or AIF is a strategy, never a fund. */
  noun: string; nounOne: string;
  /** W-223: a group of three or more has a fund at its centre; two funds are the pair. */
  hubbed: boolean;
};

const a2View = (f: InsightFinding): A2View => {
  const x = f.figures as A2Figures;
  const ip = (x.byKind['index-active'] ?? 0) + (x.byKind['index-index'] ?? 0);
  const hp = x.byKind['hybrid-equity'] ?? 0;
  const sameMarketOnly = ['index-active-pair', 'hybrid-equity-pair'].some((c) => f.guards.some((g) => g.code === c && g.effect === 'downgraded'));
  return {
    funds: x.funds, pairsInCluster: x.pairsInCluster, pairsAtBand: x.pairsAtBand, band: x.bandPct, maxPair: x.maxPairPct,
    hub: labelOf(f, x.hub), hubMean: x.hubMeanPct, cr: x.clusterCr, allAtBand: x.pairsAtBand === x.pairsInCluster,
    indexPairs: positive(ip), hybridPairs: positive(hp), sameMarketOnly, indexOnly: sameMarketOnly && hp === 0, names: rowNames(f),
    noun: vehicleNoun(f), nounOne: vehicleNoun(f, true), hubbed: x.funds > 2,
  };
};

export const A2_CLAUSES: ClauseSet<A2View> = {
  testId: 'CIO-A2', shape: 'cluster', view: a2View, names: (v) => [v.hub, ...v.names],
  headline: { kind: 'count', path: 'pairsAtBand', label: 'pairs overlapping at the band' },
  claim: [
    // W-205 (sentences): a group of two is one pair, said as one
    { id: 'a2.c.two', fits: (v) => !v.sameMarketOnly && v.funds === 2, sentences: ['{count:funds} {text:noun} holding {money:cr} share {pct:maxPair} of their holdings.'] },
    { id: 'a2.c.group', fits: (v) => !v.sameMarketOnly && v.allAtBand && v.funds > 2, sentences: ['{count:funds} {text:noun} holding {money:cr} overlap as one group: every pair among them shares {pct:band} or more of its holdings.'] },
    { id: 'a2.c.some', fits: (v) => !v.sameMarketOnly && !v.allAtBand, sentences: ['{count:funds} {text:noun}[ holding {money:cr}] overlap as one group: {count:pairsAtBand} of their {count:pairsInCluster} pairs share {pct:band} or more of their holdings.'] },
    { id: 'a2.c.pairs', fits: (v) => !v.sameMarketOnly && !v.allAtBand, sentences: ['{count:pairsAtBand} pairs among {count:funds} {text:noun} share {pct:band} or more of their holdings, {money:cr} in all.'] },
    { id: 'a2.c.index', fits: (v) => v.indexOnly, sentences: ['{count:funds} {text:noun}, {money:cr}, overlap by {pct:band} or more, but each close pair sets an index fund beside another fund: the same market, not two active fees.'] },
    { id: 'a2.c.hybrid', fits: (v) => v.sameMarketOnly && !v.indexOnly, sentences: ['{count:funds} {text:noun}, {money:cr}, overlap by {pct:band} or more only where an index or hybrid fund is in the pair, the same market measured on whole-fund weights.'] },
  ],
  evidence: [
    { id: 'a2.e.hub', fits: (v) => v.hubMean >= v.band && v.funds > 2, sentences: ['{name:hub} sits at the centre, sharing {pct:hubMean} on average with the other equity funds[, and the closest pair shares {pct:maxPair}].'] },
    { id: 'a2.e.pair', fits: (v) => v.funds > 2, sentences: ['The closest pair shares {pct:maxPair} of its holdings[, and {name:hub} overlaps the other equity funds by {pct:hubMean} on average].'] },
  ],
  notes: [
    { id: 'a2.n.index1', guard: 'index-active-pair', fits: (v) => v.indexPairs === 1, sentences: ['In {count:indexPairs} of the close pairs an index fund sits beside an active one: the same market rather than two active fees.'] },
    { id: 'a2.n.index', guard: 'index-active-pair', fits: (v) => (v.indexPairs ?? 0) > 1, sentences: ['{count:indexPairs} of the close pairs set an index fund against an active one: the same market rather than two active fees.'] },
    { id: 'a2.n.hybrid', guard: 'hybrid-equity-pair', sentences: ['{count:hybridPairs} of the pairs include a hybrid fund, compared on whole-fund weights.'] },
  ],
  implication: [
    { id: 'a2.i.select', fits: (v) => !v.sameMarketOnly && v.funds > 2, sentences: ['Holding all {count:funds} pays for stock selection {count:funds} times over on largely the same stocks.'] },
    { id: 'a2.i.fee', fits: (v) => !v.sameMarketOnly && v.funds > 2, sentences: ['Beside {name:hub}, each further fund in the group adds a fee more than it adds holdings.'] },
    { id: 'a2.i.market', fits: (v) => v.sameMarketOnly, sentences: ['The overlap is the market itself, so across the {count:funds} funds it is a question of cost more than of duplication.'] },
  ],
  discussion: [
    { id: 'a2.d.hub', fits: (v) => !v.sameMarketOnly && v.funds > 2, sentences: ['Whether {name:hub} needs the others beside it is the question for the fund pages.'] },
  ],
  parent: {
    lead: [
      { id: 'a2p.l.bear', sentences: ['The holdings bear this out: '] },
      { id: 'a2p.l.detail', sentences: ['The detail confirms it: '] },
      { id: 'a2p.l.so', sentences: ['On the detail, '] },
      { id: 'a2p.l.add', sentences: ['Beyond the overlap, '] },
    ],
    implication: [
      { id: 'a2p.i.select', fits: (v) => !v.sameMarketOnly && v.funds > 2, sentences: ['Holding all {count:funds} pays for stock selection {count:funds} times over on largely the same stocks.'] },
      { id: 'a2p.i.fee', fits: (v) => !v.sameMarketOnly && v.funds > 2, sentences: ['Beside {name:hub}, each further {text:nounOne} in the group adds a fee more than it adds holdings.'] },
      { id: 'a2p.i.one', fits: (v) => !v.sameMarketOnly, sentences: ['The {money:cr} behaves closer to one position than to {count:funds} separate choices.'] },
      { id: 'a2p.i.market', fits: (v) => v.sameMarketOnly, sentences: ['The overlap is the market itself, so across the {count:funds} {text:noun} it is a question of cost more than of duplication.'] },
    ],
    discussion: [
      { id: 'a2p.d.hub', fits: (v) => !v.sameMarketOnly && v.funds > 2, sentences: ['Whether {name:hub} needs the others beside it is the matter to weigh.'] },
    ],
  },
  child: {
    item: [
      { id: 'a2.k.all', fits: (v) => v.allAtBand && !v.sameMarketOnly && v.inAll === true, sentences: ['all {count:pairsAtBand} pairs among them share {pct:band} or more of their holdings[?hubbed , with {name:hub} at the centre]'] },
      { id: 'a2.k.pair', fits: (v) => v.funds === 2 && !v.sameMarketOnly && v.inAll !== true, sentences: ['{count:funds} of them share {pct:maxPair} of their holdings'] },
      { id: 'a2.k.allsub', fits: (v) => v.funds > 2 && v.allAtBand && !v.sameMarketOnly && v.inAll !== true, sentences: ['{count:funds} of them overlap pair by pair at {pct:band} or more[?hubbed , with {name:hub} at the centre]'] },
      { id: 'a2.k.some', fits: (v) => !v.allAtBand && !v.sameMarketOnly, sentences: ['{count:pairsAtBand} of the {count:pairsInCluster} pairs share {pct:band} or more[?hubbed , with {name:hub} at the centre]'] },
      { id: 'a2.k.hub', fits: (v) => v.funds > 2 && !v.sameMarketOnly && v.hubMean >= v.band, sentences: ['{name:hub} overlaps the other equity funds by {pct:hubMean} on average[ and the closest pair shares {pct:maxPair}]'] },
      { id: 'a2.k.market1', fits: (v) => v.sameMarketOnly && v.pairsAtBand === 1, sentences: ['one pair overlaps by {pct:maxPair}, an index fund beside another fund and so the same market'] },
      { id: 'a2.k.market', fits: (v) => v.sameMarketOnly && v.pairsAtBand > 1, sentences: ['{count:pairsAtBand} pairs overlap by {pct:band} or more, each with an index fund in it, the same market'] },
    ],
  },
};

// ---------------------------------------------------------------------------------------------------------- CIO-A3

export type A3View = { category: string; funds: number; cr: number; shareEq: number; shared: number | null; listed: number; someUnlisted: boolean };

const a3View = (f: InsightFinding): A3View => {
  const x = f.figures as A3Figures;
  return {
    category: categoryName(x.category), funds: x.funds, cr: x.categoryCr, shareEq: x.shareOfEquityFunds, shared: positive(x.sharedCompanies),
    listed: x.fundsWithList, someUnlisted: x.fundsWithList < x.funds,
  };
};

export const A3_CLAUSES: ClauseSet<A3View> = {
  testId: 'CIO-A3', shape: 'category', view: a3View, names: (v) => [v.category],
  headline: { kind: 'money', path: 'cr', label: 'in one category' },
  claim: [
    { id: 'a3.c.hold', sentences: ['{count:funds} {name:category} funds, by stated category, hold {money:cr}, {share:shareEq} of the equity fund money.'] },
    { id: 'a3.c.in', sentences: ['In {name:category}, by stated category, the portfolio holds {count:funds} funds and {money:cr}, {share:shareEq} of the equity fund money.'] },
    { id: 'a3.c.money', sentences: ['{money:cr}, {share:shareEq} of the equity fund money, sits in {count:funds} {name:category} funds by stated category.'] },
    { id: 'a3.c.of', sentences: ['Of the equity fund money, {share:shareEq} sits in {count:funds} {name:category} funds by stated category, {money:cr} in all.'] },
    { id: 'a3.c.takes', sentences: ['{name:category}, by stated category, takes {count:funds} funds and {money:cr}, {share:shareEq} of the equity fund money.'] },
  ],
  evidence: [
    { id: 'a3.e.shared', sentences: ['{count:shared} companies appear in more than one of them[?someUnlisted , counted over the {count:listed} with a company list].'] },
  ],
  implication: [
    { id: 'a3.i.pool', sentences: ['Within {name:category}, each added fund draws on the same pool of companies.'] },
    { id: 'a3.i.repeat', sentences: ['A further {name:category} fund repeats companies the other {count:funds} already hold more often than it adds new ones.'] },
    { id: 'a3.i.compete', sentences: ['The {count:funds} {name:category} funds compete for the same companies rather than add new ones.'] },
  ],
  child: {
    item: [
      { id: 'a3.k.are', sentences: ['{count:funds} of the funds are {name:category} funds by stated category[?partOnly , {money:cr} together]'] },
      { id: 'a3.k.takes', sentences: ['{name:category}, by stated category, accounts for {count:funds} of the funds[?partOnly , {money:cr} together]'] },
    ],
  },
};

// ---------------------------------------------------------------------------------------------------------- CIO-H1

export type H1View = { regularCr: number; rupees: number; bpsOnRegular: number; bpsOfBook: number; unpriced: number | null; planNotStated: number | null };

const h1View = (f: InsightFinding): H1View => {
  const x = f.figures as H1Figures;
  return {
    regularCr: x.regularCr, rupees: x.rupeesPerYear, bpsOnRegular: x.bpsOnRegular, bpsOfBook: x.bpsOfBook,
    unpriced: positive(x.unpricedRegularCr), planNotStated: positive(x.planNotStatedCr),
  };
};

export const H1_CLAUSES: ClauseSet<H1View> = {
  testId: 'CIO-H1', shape: 'cost', view: h1View, names: () => [],
  headline: { kind: 'inr', path: 'rupees', label: 'a year above Direct' },
  claim: [
    { id: 'h1.c.hold', sentences: ['Regular plans, going by the scheme names, hold {money:regularCr} of the fund money.', 'The same schemes in Direct plans cost {inr:rupees} a year less, {bps:bpsOnRegular} on that money.'] },
    { id: 'h1.c.pays', sentences: ['The {money:regularCr} held in Regular plans, as the scheme names state them, pays {bps:bpsOnRegular} a year more than Direct.', 'That is {inr:rupees} a year.'] },
    { id: 'h1.c.premium', sentences: ['On the plan each scheme name states, {money:regularCr} is in Regular plans.', 'It pays {inr:rupees} a year over Direct, {bps:bpsOnRegular} on that money, every year.'] },
    { id: 'h1.c.sits', sentences: ['Going by the scheme names, {money:regularCr} sits in Regular plans.', 'Their Direct equivalents would cost {inr:rupees} a year less.'] },
  ],
  notes: [
    { id: 'h1.n.unpriced', sentences: ['{money:unpriced} more in Regular plans has no Direct ratio on file and is not in the figure.'] },
    { id: 'h1.n.plan', sentences: ['{money:planNotStated} in funds whose names do not state the plan is not in the figure.'] },
  ],
  implication: [
    { id: 'h1.i.every', sentences: ['The difference is paid every year whatever the funds return: {bps:bpsOfBook} of the portfolio.'] },
    { id: 'h1.i.certain', sentences: ['Unlike a gap in returns, it is certain and recurs every year: {bps:bpsOfBook} of the portfolio.'] },
  ],
  child: {
    sentences: [
      { id: 'h1.k.across', sentences: ['Across all the funds, Regular plans, going by the scheme names, cost {inr:rupees} a year more than Direct[, {bps:bpsOnRegular} on the money in them].'] },
      { id: 'h1.k.add', sentences: ['The Regular plans, as the scheme names state them, add {inr:rupees} a year over Direct[, {bps:bpsOfBook} of the portfolio].'] },
    ],
  },
};

export const sameJobNames = (f: InsightFinding): string[] => [...rowNames(f), ...f.rows.funds.map((r) => fundName(r.label))];
