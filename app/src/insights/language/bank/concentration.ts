// Clauses of the concentration findings (W-201): CIO-B1 (one company through several wrappers), CIO-B3 (one sector),
// CIO-B4 (one fund house; the manager branch is supporting only, D237.2), CIO-B5 (a few lines), CIO-C2 (direct shares the
// funds already own), CIO-F1 (one issuer of the debt), and each one's "what is right". A positive states the figure that
// makes it true and the limit it is read against, never praise. Views pick the finding's figures; none computes one.

import type { InsightFinding } from '../../finding.ts';
import type { B1Figures, B1PositiveFigures } from '../../tests/cio-b1.ts';
import type { B3Figures } from '../../tests/cio-b3.ts';
import type { B4HouseFigures, B4ManagerFigures, B4PositiveFigures } from '../../tests/cio-b4.ts';
import type { B5Figures } from '../../tests/cio-b5.ts';
import type { C2Figures } from '../../tests/cio-c2.ts';
import type { F1Figures, F1PositiveFigures } from '../../tests/cio-f1.ts';
import type { ClauseSet } from '../clauses.ts';
import { count, fundName, share } from '../format.ts';
import { positive, rowNames } from './views.ts';

const isPos = (f: InsightFinding): boolean => f.severity === 'positive';
const moderateOf = (f: InsightFinding): boolean => f.evidenceClass !== 'high';

/** The routes by which the portfolio reaches one company, each with its rupees (B1's own figures). */
export type Route = { cr: number; how: string };
export function routesOf(x: { directCr: number; viaFundsCr: number; viaDebtCr?: number; fundsHolding?: number }): Route[] {
  const out: Route[] = [];
  if (x.directCr > 0) out.push({ cr: x.directCr, how: 'directly' });
  if (x.viaFundsCr > 0) out.push({ cr: x.viaFundsCr, how: x.fundsHolding ? `through ${count(x.fundsHolding)} fund${x.fundsHolding === 1 ? '' : 's'}` : 'through the funds' });
  if ((x.viaDebtCr ?? 0) > 0) out.push({ cr: x.viaDebtCr!, how: 'as its debt' });
  // a route under 1% of the company's total is left to the evidence rows (it would print as a few thousand rupees)
  const total = out.reduce((t, r) => t + r.cr, 0);
  return out.filter((r) => r.cr >= 0.01 * total);
}
export const ROUTE_ITEM = { route: '{money:cr} {text:how}' } as const;

// ---------------------------------------------------------------------------------------------------------- CIO-B1

export type B1View = {
  pctEq: number; equityCr: number;
  pos: boolean; co: string; total: number; share: number; lines: number; routes: Route[]; limit: number | null; over: boolean; under: boolean;
  notLooked: number | null; moderate: boolean;
  largest: string | null; largestShare: number | null; companies: number | null;
};

const b1View = (f: InsightFinding): B1View => {
  if (isPos(f)) {
    const x = f.figures as B1PositiveFigures;
    return {
      pctEq: x.largest?.pctOfEquity ?? 0, equityCr: x.equityCr,
      pos: true, co: '', total: 0, share: 0, lines: 0, routes: [], limit: x.limitPct, over: false, under: true, notLooked: positive(x.notLookedThroughCr), moderate: moderateOf(f),
      largest: x.largest?.label ?? null, largestShare: x.largest?.shareOfBook ?? null, companies: x.companies,
    };
  }
  const x = f.figures as B1Figures;
  // round 2: the single-stock limit is read on the equity looked through, never on the book
  const over = x.aboveLimit === true;
  return {
    pctEq: x.pctOfEquity, equityCr: x.equityCr,
    pos: false, co: x.company.label, total: x.totalCr, share: x.shareOfBook, lines: x.lines, routes: routesOf(x), limit: x.limitPct, over,
    under: x.limitPct !== null && !over, notLooked: positive(x.notLookedThroughCr), moderate: moderateOf(f), largest: null, largestShare: null, companies: null,
  };
};

export const B1_CLAUSES: ClauseSet<B1View> = {
  testId: 'CIO-B1', shape: 'share', view: b1View, names: (v) => [v.co, v.largest ?? ''].filter((x) => x !== ''),
  headline: { kind: 'share', path: 'share', label: 'of the portfolio in one company' },
  items: ROUTE_ITEM,
  claim: [
    { id: 'b1.c.reach', fits: (v) => !v.pos, sentences: ['{name:co}, reached through {count:lines} lines, comes to {money:total}, {share:share} of the portfolio.'] },
    { id: 'b1.c.added', fits: (v) => !v.pos, sentences: ['Once the funds and the direct holdings are added up, {name:co} is {share:share} of the portfolio, {money:total} through {count:lines} lines.'] },
    { id: 'b1.c.one', fits: (v) => !v.pos, sentences: ['{money:total} of the portfolio, {share:share}, rests on one company, {name:co}, held through {count:lines} lines.'] },
    { id: 'b1.c.behind', fits: (v) => !v.pos, sentences: ['One company sits behind {count:lines} of the lines: {name:co}, {money:total} or {share:share} of the portfolio.'] },
    { id: 'b1.p.limit', fits: (v) => v.pos, sentences: ['No company is above the profile\'s {sharepct:limit} limit for one stock after look-through: the largest, {name:largest}, is {sharepct:pctEq:limit} of the {money:equityCr} of equity looked through[?moderate , on the {share:coverage} of equity looked through].'] },
    { id: 'b1.p.across', fits: (v) => v.pos, sentences: ['Across the {count:companies} companies the look-through reaches through every fund, share and bond, the largest, {name:largest}, is {sharepct:pctEq:limit} of the equity looked through, inside the {sharepct:limit} single-stock limit.'] },
  ],
  evidence: [
    { id: 'b1.e.that', fits: (v) => !v.pos && v.routes.length > 1, sentences: ['That is {list:routes:route}.'] },
    { id: 'b1.e.held', fits: (v) => !v.pos && v.routes.length > 1, sentences: ['It is held {list:routes:route}.'] },
  ],
  notes: [
    { id: 'b1.n.nlt', guard: 'not-looked-through', fits: (v) => !v.pos && !v.moderate, sentences: ['{money:notLooked} of equity has no holdings statement and is not in the figure.'] },
  ],
  implication: [
    { id: 'b1.i.over', fits: (v) => !v.pos && v.over, sentences: ['Its shares are {sharepct:pctEq:limit} of the {money:equityCr} of equity looked through, above the profile\'s {sharepct:limit} limit for one stock.'] },
  ],
  moderate: [
    { id: 'b1.m.cover', sentences: ['The figure is on the {share:coverage} of equity looked through.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-B3

export type B3View = {
  pos: boolean; sector: string; pct: number; eqCr: number; debtCr: number | null; total: number; shareBook: number; limit: number;
  next: { sector: string; pct: number } | null; moderate: boolean;
  /** W-223: some directly held bond money has no sector on file: the sector's debt is that of the debt funds only
   * (fundsOnly), or of the debt funds and the bonds whose issuer's sector is known (knownOnly). */
  fundsOnly: boolean; knownOnly: boolean;
};

const b3View = (f: InsightFinding): B3View => {
  const x = f.figures as B3Figures;
  return {
    pos: isPos(f), sector: x.sector, pct: x.pctOfEquity, eqCr: x.equityCr, debtCr: positive(x.debtCr), total: x.totalCr, shareBook: x.shareOfBook, limit: x.limitPct,
    next: x.next[0] ? { sector: x.next[0].sector, pct: x.next[0].pctOfEquity } : null, moderate: moderateOf(f),
    fundsOnly: (x.debtUnclassedCr ?? 0) > 0 && !((x.debtDirectCr ?? 0) > 0), knownOnly: (x.debtUnclassedCr ?? 0) > 0 && (x.debtDirectCr ?? 0) > 0,
  };
};

export const B3_CLAUSES: ClauseSet<B3View> = {
  testId: 'CIO-B3', shape: 'share', view: b3View, names: (v) => [v.sector, v.next?.sector ?? ''].filter((x) => x !== ''),
  headline: { kind: 'money', path: 'total', label: 'in one sector' },
  claim: [
    { id: 'b3.c.is', fits: (v) => !v.pos, sentences: ['{name:sector} is {sharepct:pct:limit} of the equity the portfolio holds through its funds and shares, against a {sharepct:limit} limit for one sector.'] },
    { id: 'b3.c.takes', fits: (v) => !v.pos, sentences: ['One sector, {name:sector}, takes {sharepct:pct:limit} of the listed equity[, {money:eqCr}].'] },
    { id: 'b3.c.lean', fits: (v) => !v.pos, sentences: ['The equity leans on {name:sector}: {sharepct:pct:limit} of it, {money:eqCr}, above the profile\'s {sharepct:limit} sector limit.'] },
    { id: 'b3.c.looked', fits: (v) => !v.pos && v.moderate, sentences: ['Looked through, {sharepct:pct:limit} of the equity is in {name:sector}, above the profile\'s {sharepct:limit} sector limit.'] },
    { id: 'b3.p.inside', fits: (v) => v.pos, sentences: ['The largest sector, {name:sector}, is {sharepct:pct:limit} of the equity, inside the {sharepct:limit} limit for one sector[, with {name:next.sector} next at {sharepct:next.pct:limit}].'] },
    { id: 'b3.p.no', fits: (v) => v.pos, sentences: ['No sector passes the {sharepct:limit} limit: {name:sector}, the largest, is {sharepct:pct:limit} of the equity looked through.'] },
  ],
  evidence: [
    { id: 'b3.e.funds', fits: (v) => !v.pos && v.debtCr !== null && v.fundsOnly, sentences: ['With {money:debtCr} of {name:sector} debt through debt funds on top, the sector comes to {money:total}, {share:shareBook} of the portfolio[?moderate , on the {share:coverage} of equity looked through].'] },
    { id: 'b3.e.known', fits: (v) => !v.pos && v.debtCr !== null && v.knownOnly, sentences: ['With {money:debtCr} of {name:sector} debt on top, through debt funds and the bonds whose issuer\'s sector is on file, the sector comes to {money:total}, {share:shareBook} of the portfolio.'] },
    { id: 'b3.e.debt', fits: (v) => !v.pos && v.debtCr !== null && !v.fundsOnly && !v.knownOnly, sentences: ['With {money:debtCr} of {name:sector} debt on top, the sector comes to {money:total}, {share:shareBook} of the portfolio[?moderate , on the {share:coverage} of equity looked through].'] },
    { id: 'b3.e.book', fits: (v) => !v.pos && v.debtCr === null && Math.abs(v.shareBook * 100 - v.pct) >= 0.05, sentences: ['That is {money:total}, {share:shareBook} of the portfolio[?moderate , on the {share:coverage} of equity looked through].'] },
  ],
  implication: [
    { id: 'b3.i.names', fits: (v) => !v.pos, sentences: ['{name:sector} reaches the portfolio through funds of different names, so no one statement shows it[?moderate ; the figures are on the {share:coverage} of equity looked through].'] },
    { id: 'b3.i.felt', fits: (v) => !v.pos, sentences: ['A setback in {name:sector} would be felt across funds that look different on the statement, {money:total} in all[?moderate , on the {share:coverage} looked through].'] },
  ],
  moderate: [{ id: 'b3.m.cover', sentences: ['The sector figures are on the {share:coverage} of equity looked through.'] }],
};

// ---------------------------------------------------------------------------------------------------------- CIO-B4

export type B4View = {
  kind: string; house: string | null; cr: number | null; pct: number | null; cap: number | null; mfBook: number | null; houses: number | null;
  funds: number | null; shareEq: number | null; largest: string | null; largestPct: number | null;
  /** D264 (a): two or more houses above the cap (house is then null): their count, money together, each by name. */
  nOver: number | null; overCr: number | null; h0: HouseLine | null; h1: HouseLine | null; h2: HouseLine | null; overNames: Array<{ name: string }>; single: boolean; multi: boolean;
};
type HouseLine = { house: string; pct: number; cr: number };

const b4View = (f: InsightFinding): B4View => {
  const k = (f.figures as { kind: string }).kind;
  const base: B4View = { kind: k, house: null, cr: null, pct: null, cap: null, mfBook: null, houses: null, funds: null, shareEq: null, largest: null, largestPct: null,
    nOver: null, overCr: null, h0: null, h1: null, h2: null, overNames: [], single: false, multi: false };
  if (k === 'house') {
    const x = f.figures as B4HouseFigures;
    const over = x.over ?? [{ key: '', house: x.house, cr: x.cr, pctOfMfBook: x.pctOfMfBook }];
    if (over.length < 2) return { ...base, house: x.house, cr: x.cr, pct: x.pctOfMfBook, cap: x.capPct, mfBook: x.mfBookCr, houses: x.houses, single: true };
    const line = (i: number): HouseLine | null => (over[i] ? { house: over[i]!.house, pct: over[i]!.pctOfMfBook, cr: over[i]!.cr } : null);
    return { ...base, cap: x.capPct, mfBook: x.mfBookCr, houses: x.houses, nOver: over.length, overCr: f.affectedValueCr, cr: f.affectedValueCr, h0: line(0), h1: line(1), h2: line(2), overNames: over.map((h) => ({ name: h.house })), multi: true };
  }
  if (k === 'manager') { const x = f.figures as B4ManagerFigures; return { ...base, cr: x.cr, funds: x.funds, shareEq: x.shareOfEquityFunds }; }
  const x = f.figures as B4PositiveFigures;
  return { ...base, cap: x.capPct, mfBook: x.mfBookCr, houses: x.houses, largest: x.largest?.house ?? null, largestPct: x.largest?.pct ?? null };
};

const house = (v: B4View): boolean => v.kind === 'house' && v.single;
export const B4_CLAUSES: ClauseSet<B4View> = {
  testId: 'CIO-B4', shape: 'share', view: b4View, names: (v) => [v.house ?? '', v.largest ?? '', ...v.overNames.map((h) => h.name)].filter((x) => x !== ''),
  items: { nm: '{name:name}' },
  headline: { kind: 'money', path: 'cr', label: 'with one fund house' },
  claim: [
    { id: 'b4.c.manages', fits: house, sentences: ['{name:house} manages {sharepct:pct:cap} of the mutual fund money, {money:cr}, above the {sharepct:cap} cap for one fund house.'] },
    { id: 'b4.c.runs', fits: house, sentences: ['One fund house, {name:house}, runs {money:cr} of the mutual fund money, {sharepct:pct:cap} against a {sharepct:cap} cap.'] },
    { id: 'b4.c.sits', fits: house, sentences: ['{sharepct:pct:cap} of the mutual fund book sits with {name:house}, against a {sharepct:cap} cap.'] },
    { id: 'b4.c.across', fits: house, sentences: ['Across {count:houses} fund houses, {name:house} alone holds {sharepct:pct:cap} of the fund money, above the {sharepct:cap} cap.'] },
    // D264 (a): several houses above the cap are one item that names each with its share and rupees
    { id: 'b4.c.several', fits: (v) => v.multi, sentences: ['{count:nOver} fund houses each run more than the {sharepct:cap} cap for one fund house, {money:overCr} of the mutual fund money together.'] },
    { id: 'b4.c.each', fits: (v) => v.multi, sentences: ['Each of {count:nOver} fund houses holds more of the mutual fund money than the {sharepct:cap} cap for one house allows, {money:overCr} together.'] },
    { id: 'b4.c.manager', fits: (v) => v.kind === 'manager', sentences: ['One manager is named on {count:funds} of the equity funds, {money:cr} or {share:shareEq} of the equity fund money, as the records list every current manager.'] },
    { id: 'b4.p.inside', fits: (v) => v.kind === 'houses-inside-cap', sentences: ['No fund house is above the {sharepct:cap} cap: the largest, {name:largest}, has {sharepct:largestPct:cap} of the {money:mfBook} in mutual funds.'] },
    { id: 'b4.p.spread', fits: (v) => v.kind === 'houses-inside-cap', sentences: ['The {money:mfBook} in mutual funds is spread over {count:houses} fund houses, the largest, {name:largest}, at {sharepct:largestPct:cap} against a {sharepct:cap} cap.'] },
  ],
  evidence: [
    { id: 'b4.e.two', fits: (v) => v.multi && v.nOver === 2, sentences: ['{name:h0.house} runs {sharepct:h0.pct:cap}, {money:h0.cr}, and {name:h1.house} {sharepct:h1.pct:cap}, {money:h1.cr}.'] },
    { id: 'b4.e.three', fits: (v) => v.multi && v.nOver === 3, sentences: ['{name:h0.house} runs {sharepct:h0.pct:cap}, {money:h0.cr}, and {name:h1.house} {sharepct:h1.pct:cap}, {money:h1.cr}.', '{name:h2.house} runs {sharepct:h2.pct:cap}, {money:h2.cr}.'] },
  ],
  implication: [
    { id: 'b4.i.reachn', fits: (v) => v.multi, sentences: ['Different scheme names from {list:overNames:nm} do not spread the money across different processes.'] },
    { id: 'b4.i.reach', fits: house, sentences: ['An operational or governance problem at {name:house} would reach {money:cr} at once.'] },
    { id: 'b4.i.names', fits: house, sentences: ['Different scheme names from {name:house} do not spread the {money:cr} across different processes.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-B5

export type B5View = {
  branch: 'line' | 'five' | 'pos'; lines: number; topN: number; limit: number; rule: string | null; si5: number; siN: number; top1: number; top5: number; largest: string; largestCr: number; liquid: string | null;
  /** W-205: the largest line's holdings added together, when it has several, and the IPS row's figure (one holding). */
  summed: boolean; rows: number; ipsPct: number | null; ipsName: string; own: boolean;
  /** "scheme" for a fund, "holding" for a share or a bond (a debenture is never a scheme). */
  unit: string;
};

const b5View = (f: InsightFinding): B5View => {
  const x = f.figures as B5Figures;
  const top = x.largestNonLiquid ?? x.largest;
  const branch = isPos(f) ? 'pos' : f.subjects.length === 1 ? 'line' : 'five';
  return {
    branch, lines: x.lines, topN: Math.min(5, x.lines), limit: x.limitPct, rule: x.rule, si5: x.top5SingleIssuerPct, siN: Math.min(5, x.singleIssuerLines), top1: x.liquidAtTop && x.largestNonLiquid ? x.largestNonLiquid.pct : x.top1Pct, top5: x.top5Pct, largest: fundName(top.label), largestCr: top.valueCr,
    liquid: x.liquidAtTop ? fundName(x.largest.label) : null,
    unit: x.topIsFund === false ? 'holding' : 'scheme',
    summed: (x.topHoldings ?? 0) > 1 && (Boolean(x.ipsRowName) || x.ipsRowOwn === true) && typeof x.ipsRowPct === 'number' && Math.abs(x.ipsRowPct - top.pct) >= 0.05, rows: x.topHoldings ?? 1, ipsPct: x.ipsRowPct ?? null, ipsName: x.ipsRowName ?? '', own: x.ipsRowOwn === true,
  };
};
/** W-205 (review item 1): where the IPS Single Scheme row reads another figure than the claim's line, the line the row reads
 * is named in a sentence of its own after the claim; a claim whose figure is the row's has no such sentence. W-247 (KI-544,
 * review V-204 item 6): since CR-0024 the row reads the largest scheme in scope, its plans, options, folios and holders
 * added, so the sentence says that (never that the table reads each holding apart). */
const SUMMED = 'That adds its {count:rows} holdings together; the IPS table\'s Single Scheme row reads the largest scheme with its plans, options, folios and holders added, {name:ipsName}, at {sharepct:ipsPct}.';
/** W-205 round 3: the IPS row's line holds one of the claim's own holdings. */
const SUMMED_OWN = 'That adds its {count:rows} holdings together; the IPS table\'s Single Scheme row reads {sharepct:ipsPct} for the largest scheme, its plans, options, folios and holders added.';
const both = (id: string, fits: (v: B5View) => boolean, first: string): Array<{ id: string; fits: (v: B5View) => boolean; sentences: string[] }> => [
  { id, fits: (v) => fits(v) && !v.summed, sentences: [first] },
  { id: `${id}.sum`, fits: (v) => fits(v) && v.summed && !v.own, sentences: [first, SUMMED] },
  { id: `${id}.own`, fits: (v) => fits(v) && v.summed && v.own, sentences: [first, SUMMED_OWN] },
];

const line = (v: B5View): boolean => v.branch === 'line';
const five = (v: B5View): boolean => v.branch === 'five';
export const B5_CLAUSES: ClauseSet<B5View> = {
  testId: 'CIO-B5', shape: 'share', view: b5View, names: (v) => [v.largest, v.liquid ?? '', v.summed && !v.own ? v.ipsName : ''].filter((x) => x !== ''),
  headline: { kind: 'share', path: 'top1', label: 'of the portfolio in the largest line' },
  claim: [
    ...both('b5.c.alone', line, '{name:largest} alone is {sharepct:top1:limit} of the portfolio, {money:largestCr}, above the {sharepct:limit} limit for one {text:unit}.'),
    ...both('b5.c.largest', line, 'The largest line, {name:largest}, holds {money:largestCr}, {sharepct:top1:limit} of the portfolio, against a {sharepct:limit} limit for one {text:unit}.'),
    ...both('b5.c.rests', line, '{name:largest} is {sharepct:top1:limit} of the portfolio, above the profile\'s {sharepct:limit} limit for one {text:unit}.'),
    ...both('b5.c.carries', line, 'One {text:unit}, {name:largest}, carries {money:largestCr}, {sharepct:top1:limit} of the portfolio, where the profile allows {sharepct:limit} for one {text:unit}.'),
    { id: 'b5.c.si', fits: (v) => five(v) && v.rule === 'single-issuer', sentences: ['The {count:siN} largest single-issuer lines, shares and bonds, hold {sharepct:si5} of the portfolio.'] },
    { id: 'b5.c.si2', fits: (v) => five(v) && v.rule === 'single-issuer', sentences: ['{sharepct:si5} of the portfolio sits in its {count:siN} largest single-issuer lines, shares and bonds.'] },
    { id: 'b5.c.five', fits: (v) => five(v) && v.rule !== 'single-issuer', sentences: ['The {count:topN} largest lines hold {sharepct:top5} of the portfolio across {count:lines} lines.'] },
    { id: 'b5.c.sits', fits: (v) => five(v) && v.rule !== 'single-issuer', sentences: ['{sharepct:top5} of the portfolio sits in its {count:topN} largest holdings, out of {count:lines}.'] },
    { id: 'b5.p.no', fits: (v) => v.branch === 'pos', sentences: ['No line dominates: the largest, {name:largest}, is {sharepct:top1} of the portfolio and the {count:topN} largest {sharepct:top5}, across {count:lines} lines.'] },
    { id: 'b5.p.spread', fits: (v) => v.branch === 'pos', sentences: ['The money is spread over {count:lines} lines; the largest, {name:largest}, is {sharepct:top1} of the portfolio.'] },
  ],
  notes: [
    { id: 'b5.n.liquid', guard: 'liquid-at-top', fits: (v) => v.branch !== 'pos', sentences: ['{name:liquid} is larger still but is a liquid fund, held as cash.'] },
  ],
  implication: [
    { id: 'b5.i.five', fits: (v) => line(v) && v.lines > 5, sentences: ['With it, the {count:topN} largest lines hold {sharepct:top5} of the portfolio.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-C2

export type C2View = {
  pos: boolean; direct: number; directLines: number; over: number; shareDirect: number; companies: number; most: boolean;
  largest: { label: string; directCr: number; viaFundsCr: number; funds: number } | null; moderate: boolean;
  /** The share prints as 0.0%: said as "none". */
  noneShared: boolean;
};

const c2View = (f: InsightFinding): C2View => {
  const x = f.figures as C2Figures;
  return {
    pos: isPos(f), direct: x.directCr, directLines: x.directLines, over: x.overlappedCr, shareDirect: x.shareOfDirect, companies: x.overlappedCompanies,
    most: x.shareOfDirect > 0.5, noneShared: share(x.shareOfDirect) === share(0), largest: x.largest && x.largest.viaFundsCr > 0 ? x.largest : null, moderate: moderateOf(f),
  };
};

export const C2_CLAUSES: ClauseSet<C2View> = {
  testId: 'CIO-C2', shape: 'share', view: c2View, names: (v) => (v.largest ? [v.largest.label] : []),
  headline: { kind: 'share', path: 'shareDirect', label: 'of direct equity in companies the funds own' },
  claim: [
    { id: 'c2.c.already', fits: (v) => !v.pos, sentences: ['{money:over} of the {money:direct} held in shares, {share:shareDirect}, is in companies the funds already own.'] },
    { id: 'c2.c.also', fits: (v) => !v.pos, sentences: ['{count:companies} of the {count:directLines} shares held directly are also held by the funds, {money:over} of {money:direct}.'] },
    { id: 'c2.c.most', fits: (v) => !v.pos && v.most, sentences: ['Most of the direct equity repeats the funds: {share:shareDirect} of {money:direct} is in companies they hold.'] },
    { id: 'c2.c.both', fits: (v) => !v.pos, sentences: ['The direct shares and the funds meet in {count:companies} companies, {money:over} of the {money:direct} held directly.'] },
    // W-205 (sentences): "none" for a share that prints 0.0%, never "0.0% ... so most"
    { id: 'c2.p.adds', fits: (v) => v.pos && !v.noneShared, sentences: ['Of the {money:direct} held in shares, {share:shareDirect} is in companies the funds also own, so most of the direct book adds companies the funds do not hold.'] },
    { id: 'c2.p.none', fits: (v) => v.pos && v.noneShared, sentences: ['None of the {money:direct} held in shares is in a company the funds also own: the direct book adds companies the funds do not hold.'] },
  ],
  evidence: [
    { id: 'c2.e.largest', fits: (v) => !v.pos, sentences: ['The largest is {name:largest.label}: {money:largest.directCr} held directly and {money:largest.viaFundsCr} through {count:largest.funds} funds.'] },
  ],
  implication: [
    { id: 'c2.i.weight', fits: (v) => !v.pos, sentences: ['The {money:direct} held directly adds weight to companies already in the funds more than it adds new ones[?moderate , on the fund holdings looked through].'] },
    { id: 'c2.i.double', fits: (v) => !v.pos, sentences: ['For {share:shareDirect} of the direct money, the choice of shares repeats positions the fund managers have already taken[?moderate , on the fund holdings looked through].'] },
    { id: 'c2.i.twice', fits: (v) => !v.pos, sentences: ['Each of the {count:companies} companies is held twice: once as shares, at no fee, and again inside the funds, where it carries the fund\'s fee[?moderate , on the fund holdings looked through].'] },
    { id: 'c2.i.monitor', fits: (v) => !v.pos, sentences: ['The direct book and the funds answer the same question {count:companies} times over[?moderate , on the fund holdings looked through].'] },
  ],
  moderate: [{ id: 'c2.m.cover', sentences: ['The overlap is on the fund holdings looked through, {share:coverage} of the fund money.'] }],
};

// ---------------------------------------------------------------------------------------------------------- CIO-F1

export type F1View = {
  pos: boolean; issuer: string; total: number; pct: number; debt: number; limit: number; lines: number; routes: Route[]; sovereign: number | null;
  largest: string | null; largestPct: number | null; hg: number | null;
  /** CR-0040 (KI-577): the IPS single-issuer row is within its limit, so a sentence may say that no issuer passes it. */
  within: boolean;
  /** CR-0040 (V-234 D3): the company named is the first row of the issuer table; it is the only row above the limit. */
  first: boolean; alone: boolean;
};

const f1View = (f: InsightFinding): F1View => {
  if (isPos(f)) {
    const x = f.figures as F1PositiveFigures;
    return { pos: true, issuer: '', total: 0, pct: 0, debt: x.debtCr, limit: x.limitPct, lines: 0, routes: [], sovereign: null, largest: x.largest?.label ?? null, largestPct: x.largest?.pctOfDebt ?? null, hg: x.highGradePctOfCredit, within: x.issuerRowNotWithin !== true, first: x.notLargestRow !== true, alone: false };
  }
  const x = f.figures as F1Figures;
  return {
    pos: false, issuer: x.issuer.label, total: x.totalCr, pct: x.pctOfDebt, debt: x.debtCr, limit: x.limitPct, lines: x.lines, routes: routesOf({ directCr: x.directCr, viaFundsCr: x.viaFundsCr }),
    sovereign: positive(x.sovereignCr), largest: null, largestPct: null, hg: null, within: false, first: x.notLargestRow !== true, alone: x.othersAbove !== true,
  };
};

export const F1_CLAUSES: ClauseSet<F1View> = {
  testId: 'CIO-F1', shape: 'share', view: f1View, names: (v) => [v.issuer, v.largest ?? ''].filter((x) => x !== ''),
  headline: { kind: 'share', path: 'pct', label: 'of the debt with one issuer' },
  items: ROUTE_ITEM,
  claim: [
    { id: 'f1.c.is', fits: (v) => !v.pos, sentences: ['{name:issuer} is {sharepct:pct:limit} of the debt, {money:total} of {money:debt}, against the profile\'s {sharepct:limit} limit for one issuer.'] },
    { id: 'f1.c.one', fits: (v) => !v.pos && v.alone, sentences: ['One issuer, {name:issuer}, carries {sharepct:pct:limit} of the {money:debt} in debt, above the {sharepct:limit} single-issuer limit.'] },
    { id: 'f1.c.lent', fits: (v) => !v.pos, sentences: ['{money:total} of the debt, {sharepct:pct:limit}, is lent to {name:issuer}.'] },
    { id: 'f1.c.of', fits: (v) => !v.pos, sentences: ['Of {money:debt} in debt, {name:issuer} accounts for {money:total}, or {sharepct:pct:limit}.'] },
    { id: 'f1.p.spread', fits: (v) => v.pos && v.within && v.first, sentences: ['The {money:debt} in debt is spread: the largest issuer, {name:largest}, is {sharepct:largestPct:limit} of it against a {sharepct:limit} limit[, and {sharepct:hg} of the credit is high grade].'] },
    { id: 'f1.p.grade', fits: (v) => v.pos && v.within, sentences: ['{sharepct:hg} of the credit in the {money:debt} of debt is high grade, and no issuer passes the {sharepct:limit} limit.'] },
    { id: 'f1.p.credit', fits: (v) => v.pos && !v.within, sentences: ['{sharepct:hg} of the credit in the {money:debt} of debt is high grade.'] },
  ],
  evidence: [
    { id: 'f1.e.routes', fits: (v) => !v.pos && v.routes.length > 1, sentences: ['It is held {list:routes:route}.'] },
  ],
  notes: [
    { id: 'f1.n.sov', guard: 'sovereign-excluded', fits: (v) => !v.pos, sentences: ['A further {money:sovereign} is in government paper, which the IPS table counts as an issuer too.'] },
  ],
  implication: [
    { id: 'f1.i.event', fits: (v) => !v.pos, sentences: ['A credit event at {name:issuer} would reach {sharepct:pct:limit} of the debt at once.'] },
    { id: 'f1.i.lines', fits: (v) => !v.pos && v.lines > 1, sentences: ['The debt is less spread than its lines suggest: {count:lines} of them lead to {name:issuer}.'] },
    { id: 'f1.i.lender', fits: (v) => !v.pos, sentences: ['As a lender the portfolio depends on {name:issuer} for {money:total} of its debt.'] },
    { id: 'f1.i.limit', fits: (v) => !v.pos && v.first && v.alone, sentences: ['Past the {sharepct:limit} single-issuer limit, the credit quality of the debt rests on one borrower, {name:issuer}.'] },
  ],
};

export const concentrationNames = (f: InsightFinding): string[] => rowNames(f);
