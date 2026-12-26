// Clauses of the cost against the profile's ceiling (CIO-H2C) and of the three merged findings (W-201): one company (B1,
// F1, C2: the company, the routes with rupees, the share of the portfolio, the limit it is read against, what it means),
// one sleeve (D1 and C3: the trailing gap and the client's own XIRR gap, never summed or compared as one figure) and the
// cost (H1 and H2C). A merged view reads its children's figures; none is computed here. H2C's figures are on the IPS row's
// base: the book less the value whose fee is not known (review item 1).

import type { InsightFinding } from '../../finding.ts';
import type { B1Figures } from '../../tests/cio-b1.ts';
import type { C2Figures } from '../../tests/cio-c2.ts';
import type { F1Figures } from '../../tests/cio-f1.ts';
import type { H1Figures } from '../../tests/cio-h1.ts';
import type { H2CFigures } from '../../tests/cio-h2c.ts';
import type { ClauseSet, Phrasing } from '../clauses.ts';
import { positive } from './views.ts';
import { money, type BesideLimit } from '../format.ts';
import { ROUTE_ITEM, routesOf, type Route } from './concentration.ts';
import { D1_CLAUSES, type D1View } from './quality.ts';
import { c3View, type C3View } from './returns.ts';

const childOf = (f: InsightFinding, t: string): InsightFinding | undefined => (f.children ?? []).find((c) => c.testId === t) ?? (f.testId === t ? f : undefined);

// ---------------------------------------------------------------------------------------------------------- CIO-H2C

export type H2CView = {
  pos: boolean; rupees: number; base: number; bps: number; ceiling: number; over: number | null; rupeesOver: number | null; profile: string;
  noFee: number | null; unpriced: number | null; priced: number; bpsPriced: number; limited: boolean;
  /** W-205 (D243.2): the IPS cost row's figure and its split (null without the IPS facts): the disclosed fund cost and the
   * fee the cost section assumes for PMS and AIF, each in basis points of the book and on its value. */
  ips: boolean; disc: number | null; discCr: number | null; asm: number | null; asmCr: number | null; asmWhat: string | null; discOnly: boolean;
  /** D246 N1: what the disclosed part is made of; the funds with no ratio left out; PMS or AIF money not included. */
  discWhat: string; nilCr: number | null; outCr: number | null; outWhat: string; anyNil: boolean; nilOnly: boolean; outOnly: boolean; nilOut: boolean;
  /** CR-0036: every line has a ratio, so the cost is the whole portfolio's; else the sentence says it is on the money with one. */
  whole: boolean;
  /** W-247 (KI-539): the cost beside the ceiling with the verdict's side, so a figure above it never prints on it (format.ts bpsBeside). */
  vs: BesideLimit;
};

const ASSUMED_WHAT: Readonly<Record<string, string>> = { PMS: 'PMS', AIF: 'AIF' };
const h2cView = (x: H2CFigures, f: InsightFinding): H2CView => {
  const v = h2cBase(x, f);
  const nil = v.nilCr !== null, out = v.outCr !== null;
  return { ...v, whole: !nil && !out, anyNil: nil || out, nilOnly: nil && !out, outOnly: out && !nil, nilOut: nil && out };
};
const h2cBase = (x: H2CFigures, f: InsightFinding): H2CView => {
  const c = x.ips ?? null;
  const asm = c ? c.assumed : [];
  return {
    pos: f.severity === 'positive', rupees: x.rupeesPerYear, base: c ? c.pricedCr : x.baseCr, bps: c ? c.bp : x.bpsOfBook, ceiling: x.ceilingBp, over: positive(x.overBp), rupeesOver: positive(x.rupeesOverPerYear),
    vs: { limit: x.ceilingBp, above: f.severity !== 'positive' && positive(x.overBp) !== null },
    profile: x.profile, noFee: c ? null : positive(x.noFeeOnFileCr), unpriced: positive(x.unpricedCr), priced: x.pricedCr, bpsPriced: x.bpsOfPriced, limited: f.evidenceClass === 'data-limited',
    ips: c !== null, // the two parts are printed so that they add up to the row as printed (whole basis points): the assumed part is the
    // printed total less the printed disclosed part
    disc: c ? c.disclosed.bp : null, discCr: c ? positive(c.disclosed.cr) : null, asm: c ? positive(c.assumedBpShown) : null, asmCr: c ? positive(c.assumedCr) : null,
    // the disclosed-only split is said only when it is not the whole book again (one figure printed twice says nothing)
    discOnly: c !== null && asm.length === 0 && c.disclosed.cr > 0 && money(c.disclosed.cr) !== money(c.pricedCr),
    asmWhat: asm.length > 0 ? asm.map((a) => ASSUMED_WHAT[a.group]!).join(' and ') : null,
    discWhat: (c?.disclosedGroups ?? ['mutual funds']).join(' and ') || 'mutual funds',
    nilCr: c ? positive(c.nilFundCr ?? 0) : null, outCr: c ? positive((c.notCounted ?? []).reduce((t, x) => t + x.cr, 0)) : null,
    outWhat: (c?.notCounted ?? []).map((x) => x.group).join(' and '),
    anyNil: false, nilOnly: false, outOnly: false, nilOut: false, whole: true,
  };
};

/** W-205 (D243.2): the split of the IPS row's figure, as one sentence: the disclosed fund cost and, when there is one, the
 * fee the cost section assumes for PMS and AIF, each on its value; an assumed fee is never called disclosed. */
// D246 N1: every basis-point part is of the portfolio (one base per figure), the money behind each part named for what it is
const SPLIT_ASSUMED = 'Disclosed ratios on {money:discCr} of {text:discWhat} give {bps:disc}[?whole  of the portfolio]; the fee the cost section assumes for {text:asmWhat} on {money:asmCr} gives {bps:asm}, not disclosed.';
const SPLIT_DISCLOSED = 'All of it comes from disclosed ratios, on {money:discCr} of {text:discWhat}.';
// D246 N1: money the row counts at nil, or not at all, is named with its amount (never silently at nil)
const NIL: Array<[string, (v: H2CView) => boolean, string]> = [
  ['n', (v) => v.nilOnly, '{money:nilCr} in funds with no ratio is left out.'],
  ['o', (v) => v.outOnly, '{money:outCr} of {text:outWhat} is not included: the cost section counts it neither as disclosed nor as assumed.'],
  ['no', (v) => v.nilOut, '{money:nilCr} in funds with no ratio is left out, and {money:outCr} of {text:outWhat} is not included.'],
];
/** One phrasing per case of the split (with an assumed fee, disclosed only, neither), each with and without the line
 * naming the money counted at nil or not counted. */
function withSplit(id: string, fits: (v: H2CView) => boolean, first: string): Array<Phrasing<H2CView>> {
  const base: Array<Phrasing<H2CView>> = [
    { id, fits: (v) => fits(v) && v.asm !== null, sentences: [first, SPLIT_ASSUMED] },
    { id: `${id}.d`, fits: (v) => fits(v) && v.asm === null && v.discOnly, sentences: [first, SPLIT_DISCLOSED] },
    { id: `${id}.0`, fits: (v) => fits(v) && v.asm === null && !v.discOnly, sentences: [first] },
  ];
  return base.flatMap((p) => [
    { ...p, fits: (v: H2CView) => (p.fits?.(v) ?? true) && !v.anyNil },
    ...NIL.map(([k, f, t]) => ({ ...p, id: `${p.id}.${k}`, fits: (v: H2CView) => (p.fits?.(v) ?? true) && f(v), sentences: [...p.sentences, t] })),
  ]);
}
const over = (v: H2CView): boolean => !v.pos && v.over !== null;
const ipsOver = (v: H2CView): boolean => over(v) && v.ips;
const oldOver = (v: H2CView): boolean => over(v) && !v.ips;
export const H2C_CLAUSES: ClauseSet<H2CView> = {
  testId: 'CIO-H2C', shape: 'cost', view: (f) => h2cView(f.figures as H2CFigures, f), names: (v) => [v.profile],
  headline: { kind: 'bps', path: 'bps', label: 'a year against the profile\'s ceiling', beside: 'vs' },
  claim: [
    // W-205 (D243.2): the IPS cost row's figure, on its base, the whole portfolio
    // the claim carries the split of the figure (D243.2), so a merged or trimmed item never prints the figure without it
    ...withSplit('h2c.c.row', ipsOver, 'The portfolio costs {bps:bps:vs} a year on [?whole its ][?anyNil the ]{money:base}[?anyNil  with a ratio], {bps:over:across} above the {text:profile} profile\'s ceiling of {bps:ceiling}.'),
    ...withSplit('h2c.c.rowat', ipsOver, 'On the {money:base} of the portfolio[?anyNil  with a ratio], costs run at {bps:bps:vs} a year, {bps:over:across} above the {bps:ceiling} the {text:profile} profile allows.'),
    { id: 'h2c.c.cost', fits: oldOver, sentences: ['The funds cost {bps:bps:vs} a year on the {money:base} whose fees are known, {bps:over:across} above the {text:profile} profile\'s ceiling of {bps:ceiling}.'] },
    { id: 'h2c.c.at', fits: oldOver, sentences: ['On the {money:base} whose fees are known, fund costs run at {bps:bps:vs} a year, {bps:over:across} above the {bps:ceiling} the {text:profile} profile allows.'] },
    { id: 'h2c.c.excess', fits: oldOver, sentences: ['Fund costs run {bps:over:across} above the {text:profile} profile\'s ceiling of {bps:ceiling}, about {inr:rupeesOver:across} a year.'] },
    { id: 'h2c.c.about', fits: oldOver, sentences: ['Fund costs come to about {inr:rupees} a year, {bps:bps:vs} where the fee is known, against the {text:profile} profile\'s ceiling of {bps:ceiling}.'] },
    ...withSplit('h2c.p.row', (v) => v.pos && v.ips, 'The portfolio costs {bps:bps:vs} a year on [?whole its ][?anyNil the ]{money:base}[?anyNil  with a ratio], inside the {text:profile} profile\'s ceiling of {bps:ceiling}.'),
    { id: 'h2c.p.inside', fits: (v) => v.pos && !v.ips, sentences: ['The funds cost {bps:bps:vs} a year on the {money:base} with a known fee, inside the {text:profile} profile\'s ceiling of {bps:ceiling}[, before {money:noFee} of PMS and AIF with no fee on file].'] },
    { id: 'h2c.p.within', fits: (v) => v.pos && !v.ips, sentences: ['Fund costs of about {inr:rupees} a year are {bps:bps:vs} where the fee is known, within the {bps:ceiling} the {text:profile} profile allows.'] },
    { id: 'h2c.l.confirm', fits: (v) => !v.pos && v.over === null, sentences: ['The cost of {bps:bps:vs} on the {money:base} with a known fee sits inside the {bps:ceiling} ceiling, but it is to be confirmed[: {money:noFee} of PMS and AIF has no fee on file].'] },
  ],
  evidence: [
    // the split of the row's figure: the disclosed part and the assumed part, each named and on its value (D243.2)
    { id: 'h2c.e.rupees', fits: oldOver, sentences: ['That is about {inr:rupeesOver:across} a year above the ceiling.'] },
    { id: 'h2c.e.rate', fits: oldOver, sentences: ['Above the ceiling the funds cost about {inr:rupeesOver:across} a year.'] },
  ],
  implication: [
    { id: 'h2c.i.every', fits: over, sentences: ['About {inr:rupeesOver:across} a year above the ceiling is paid whatever the portfolio returns.'] },
    { id: 'h2c.i.first', fits: over, sentences: ['About {inr:rupeesOver:across} a year above the ceiling comes out of the return before any holding adds value.'] },
    { id: 'h2c.i.return', fits: over, sentences: ['Every year the portfolio must earn about {inr:rupeesOver:across} more than the profile assumes just to stand level.'] },
    { id: 'h2c.i.structure', fits: over, sentences: ['It is a cost of the structure rather than of one holding: about {inr:rupeesOver:across} a year above the ceiling.'] },
  ],
  dataLimited: [
    { id: 'h2c.d.confirm', fits: (v) => v.noFee !== null, sentences: ['The comparison with the ceiling is to be confirmed until the fees of the {money:noFee} of PMS and AIF are on file.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- company

export type CompanyView = {
  co: string; total: number; share: number | null; lines: number; routes: Route[]; stockLimit: number | null; stockRel: string | null;
  debtPct: number | null; issuerLimit: number | null; hasDebt: boolean; c2Share: number | null; direct: number | null; moderate: boolean;
  /** Above the single-stock limit (on the equity looked through) or the issuer limit (on the debt). */
  above: boolean; stockPct: number | null; equityCr: number | null; debtCr: number | null; stockAbove: boolean; debtAbove: boolean;
};

const companyView = (f: InsightFinding): CompanyView => {
  const b1 = childOf(f, 'CIO-B1');
  const f1 = childOf(f, 'CIO-F1');
  const c2 = childOf(f, 'CIO-C2');
  const bx = b1?.figures as B1Figures | undefined;
  const fx = f1?.figures as F1Figures | undefined;
  const cx = c2?.figures as C2Figures | undefined;
  const label = bx?.company.label ?? fx?.issuer.label ?? cx?.largest?.label ?? '';
  const stockLimit = bx?.limitPct ?? null;
  return {
    co: label, total: bx?.totalCr ?? fx?.totalCr ?? 0, share: bx ? bx.shareOfBook : null, lines: bx?.lines ?? fx?.lines ?? 0, routes: bx ? routesOf(bx) : fx ? routesOf({ directCr: fx.directCr, viaFundsCr: fx.viaFundsCr }) : [],
    stockLimit, stockRel: bx && stockLimit !== null ? (bx.aboveLimit ? 'above' : 'inside') : null,
    stockPct: bx?.pctOfEquity ?? null, equityCr: bx?.equityCr ?? null, debtCr: fx?.debtCr ?? null,
    stockAbove: bx?.aboveLimit === true, debtAbove: fx !== undefined && fx.pctOfDebt > fx.limitPct,
    debtPct: fx?.pctOfDebt ?? null, issuerLimit: fx?.limitPct ?? null, hasDebt: (bx?.viaDebtCr ?? 0) > 0 || fx !== undefined,
    c2Share: cx ? cx.shareOfDirect : null, direct: cx ? cx.directCr : null, moderate: f.evidenceClass !== 'high',
    above: bx?.aboveLimit === true || (fx !== undefined && fx.pctOfDebt > fx.limitPct),
  };
};

export const COMPANY_CLAUSES: ClauseSet<CompanyView> = {
  testId: 'MERGE-company', shape: 'share', view: companyView, names: (v) => [v.co],
  headline: { kind: 'share', path: 'share', label: 'of the portfolio in one company' },
  items: ROUTE_ITEM,
  claim: [
    { id: 'co.c.added', sentences: ['{name:co} is {share:share} of the portfolio once its shares, its debt and the funds that hold it are added up: {money:total} through {count:lines} lines.'] },
    { id: 'co.c.routes', sentences: ['Added up across its routes, {name:co} comes to {money:total}, {share:share} of the portfolio, through {count:lines} lines.'] },
    { id: 'co.c.depends', sentences: ['{money:total} of the portfolio, {share:share}, depends on one company, {name:co}, reached through {count:lines} lines.'] },
    { id: 'co.c.behind', sentences: ['One company, {name:co}, sits behind {count:lines} of the lines: {money:total} in all, {share:share} of the portfolio.'] },
  ],
  evidence: [
    { id: 'co.e.that', fits: (v) => v.routes.length > 1, sentences: ['That is {list:routes:route}.'] },
    { id: 'co.e.held', fits: (v) => v.routes.length > 1, sentences: ['It is held {list:routes:route}.'] },
  ],
  implication: [
    { id: 'co.n.both', fits: (v) => v.stockAbove && v.debtAbove, sentences: ['Its shares are {sharepct:stockPct:stockLimit} of the {money:equityCr} of equity looked through, above the profile\'s {sharepct:stockLimit} limit for one stock.', 'Its paper is {sharepct:debtPct:issuerLimit} of the {money:debtCr} of debt, above the {sharepct:issuerLimit} limit for one issuer.'] },
    { id: 'co.n.stock', fits: (v) => v.stockAbove && !v.debtAbove, sentences: ['Its shares are {sharepct:stockPct:stockLimit} of the {money:equityCr} of equity looked through, above the profile\'s {sharepct:stockLimit} limit for one stock.'] },
    { id: 'co.n.debt', fits: (v) => !v.stockAbove && v.debtAbove, sentences: ['Its paper is {sharepct:debtPct:issuerLimit} of the {money:debtCr} of debt, above the {sharepct:issuerLimit} limit for one issuer.'] },
  ],
  notes: [
    { id: 'co.i.lender', fits: (v) => v.hasDebt, sentences: ['A setback at {name:co} would reach the portfolio as a shareholder and as a lender at once[?moderate , on the {share:coverage} of equity looked through].'] },
    { id: 'co.i.direct', fits: (v) => v.c2Share !== null && !v.hasDebt, sentences: ['The shares held directly add to what the funds already own: {share:c2Share} of the {money:direct} in direct equity is in their companies.'] },
  ],
  discussion: [
    { id: 'co.d.weigh', sentences: ['Whether {share:share} of the portfolio in {name:co} is a position the family means to hold is the matter to weigh.'] },
    { id: 'co.d.intend', sentences: ['The question it raises is whether the {money:total} in {name:co} is intended or the sum of separate choices.'] },
  ],
  moderate: [{ id: 'co.m.cover', sentences: ['The figure is on the {share:coverage} of equity looked through.'] }],
};

// ---------------------------------------------------------------------------------------------------------- sleeve

/** W-205 (sentences): the C3 lines of one gap said once ("A and B by 700 basis points each"), never "A by 700 basis points
 * and B by 700 basis points". */
export type C3Group = { names: string; by: string; minGap: number; each: boolean };
export type SleeveView = D1View & { c3: C3View[]; c3One: C3View | null; hasD1: boolean; hasBoth: boolean; c3g: C3Group[]; same: boolean };

const sleeveView = (f: InsightFinding): SleeveView => {
  const d1 = childOf(f, 'CIO-D1');
  const c3s = (f.children ?? []).filter((c) => c.testId === 'CIO-C3').map(c3View);
  const base = d1 ? (D1_CLAUSES.view(d1) as D1View) : ({} as D1View);
  const shown = c3s.slice(0, 2);
  const groups = new Map<string, C3Group>();
  for (const c of shown) {
    const k = `${c.by}|${c.minGap}`;
    const g = groups.get(k);
    if (g) { g.names = `${g.names} and ${c.name}`; g.each = true; } else groups.set(k, { names: c.name, by: c.by, minGap: c.minGap, each: false });
  }
  // "the same story" only when every line measured on the client's flows is one of the funds that trail on published returns
  const lagNames = new Set((base.names ?? []) as string[]);
  return { ...base, c3: shown, c3One: c3s[0] ?? null, hasD1: d1 !== undefined, hasBoth: d1 !== undefined && c3s.length > 0, c3g: [...groups.values()], same: shown.every((c) => lagNames.has(c.name)) };
};

export const SLEEVE_CLAUSES: ClauseSet<SleeveView> = {
  testId: 'MERGE-sleeve', shape: 'gap', view: sleeveView, names: (v) => [...(v.names ?? []), ...v.c3.map((c) => c.name), ...v.c3g.map((g) => g.names)],
  headline: { kind: 'inr', path: 'rupees', label: 'a year behind the benchmark' },
  items: { ...D1_CLAUSES.items, c3i: '{name:names} {text:by} {bpsn:minGap} basis points[?each  each]' },
  claim: [
    ...D1_CLAUSES.claim.map((p) => ({ ...p, id: `sl.${p.id}`, fits: (v: SleeveView) => v.hasD1 && (p.fits ? p.fits(v as never) : true) })),
    { id: 'sl.c.c3', fits: (v) => !v.hasD1, sentences: ['On the client\'s own cash flows, {name:c3One.name}, {money:c3One.cr}, trails its benchmark {text:c3One.by} {bps:c3One.minGap} a year.'] },
  ],
  evidence: [
    { id: 'sl.e.xirr', fits: (v) => v.hasD1 && v.c3.length > 0 && v.same, sentences: ['Measured on the client\'s own cash flows rather than the published returns, the XIRR trails as well: {list:c3g:c3i}.'] },
    { id: 'sl.e.own', fits: (v) => v.hasD1 && v.c3.length > 0 && v.same, sentences: ['The client\'s own XIRR tells the same story: {list:c3g:c3i}.'] },
    { id: 'sl.e.cash', fits: (v) => v.hasD1 && v.c3.length > 0 && !v.same, sentences: ['On the client\'s own cash flows, the XIRR trails its benchmark for {list:c3g:c3i}.'] },
  ],
  implication: [
    ...(D1_CLAUSES.implication ?? []).map((p) => ({ ...p, id: `sl.${p.id}`, fits: (v: SleeveView) => v.hasD1 && (p.fits ? p.fits(v as never) : true) })),
    { id: 'sl.i.c3', fits: (v) => !v.hasD1, sentences: ['On the current holding that is about {inr:c3One.rupees} a year.'] },
  ],
  discussion: (D1_CLAUSES.discussion ?? []).map((p) => ({ ...p, id: `sl.${p.id}`, fits: (v: SleeveView) => v.hasD1 && (p.fits ? p.fits(v as never) : true) })),
  moderate: D1_CLAUSES.moderate?.map((p) => ({ ...p, id: `sl.${p.id}` })),
};

// ---------------------------------------------------------------------------------------------------------- cost

export type CostView = H2CView & { h1: number | null; h1Bps: number | null; regular: number | null; covers: boolean; hasH2C: boolean };

const costView = (f: InsightFinding): CostView => {
  const h2c = childOf(f, 'CIO-H2C');
  const h1 = childOf(f, 'CIO-H1');
  const hx = h1?.figures as H1Figures | undefined;
  const base = h2c ? h2cView(h2c.figures as H2CFigures, h2c) : ({} as H2CView);
  const h1r = hx ? hx.rupeesPerYear : null;
  return { ...base, h1: h1r, h1Bps: hx ? hx.bpsOnRegular : null, regular: hx ? hx.regularCr : null, covers: h1r !== null && base.rupeesOver !== null && h1r >= base.rupeesOver, hasH2C: h2c !== undefined };
};

export const COST_CLAUSES: ClauseSet<CostView> = {
  testId: 'MERGE-cost', shape: 'cost', view: costView, names: (v) => [v.profile].filter((x) => typeof x === 'string'),
  headline: { kind: 'bps', path: 'bps', label: 'a year against the profile\'s ceiling', beside: 'vs' },
  claim: H2C_CLAUSES.claim.filter((p) => !p.id.startsWith('h2c.p.')).map((p) => ({ ...p, id: `cost.${p.id}`, fits: (v: CostView) => v.hasH2C && (p.fits ? p.fits(v as never) : true) })),
  evidence: [
    { id: 'cost.e.alone', fits: (v) => !v.covers, sentences: ['Regular plans alone, going by the scheme names, add {inr:h1} a year over Direct[, {bps:h1Bps} on the money in them].'] },
    { id: 'cost.e.of', fits: (v) => !v.covers, sentences: ['Of that cost, the premium of Regular over Direct plans, read from the scheme names, is {inr:h1} a year.'] },
    { id: 'cost.e.direct', fits: (v) => !v.covers, sentences: ['Direct plans of the same schemes, on the plan each scheme name states, would cost {inr:h1} a year less.'] },
    { id: 'cost.e.account', fits: (v) => !v.covers, sentences: ['The Regular plans, as the scheme names state them, account for {inr:h1} a year of it.'] },
  ],
  implication: [
    { id: 'cost.i.covers', fits: (v) => v.covers, sentences: ['The premium of Regular over Direct plans, {inr:h1} a year from the scheme names, is on its own larger than the {inr:rupeesOver:across} above the ceiling.'] },
    { id: 'cost.i.part', fits: (v) => !v.covers && v.rupeesOver !== null && v.h1 !== null, sentences: ['Above the ceiling the funds cost about {inr:rupeesOver:across} a year, and the plan choice explains part of it.'] },
    { id: 'cost.i.every', fits: (v) => v.rupeesOver !== null && !v.covers, sentences: ['About {inr:rupeesOver:across} a year above the ceiling recurs whatever the funds return.'] },
    { id: 'cost.i.structure', fits: (v) => v.rupeesOver !== null && !v.covers, sentences: ['This is a cost of the structure rather than of any one fund: {bps:over:across} on the whole portfolio, every year.'] },
  ],
  discussion: [
    { id: 'cost.d.advice', sentences: ['Whether the Regular plans, at {inr:h1} a year, pay for advice the family uses is the question it raises.'] },
    { id: 'cost.d.weigh', sentences: ['What {inr:h1} a year of distribution cost pays for is the matter to weigh.'] },
  ],
  moderate: H2C_CLAUSES.moderate?.map((p) => ({ ...p, id: `cost.${p.id}` })),
  dataLimited: H2C_CLAUSES.dataLimited?.map((p) => ({ ...p, id: `cost.${p.id}` })),
};
