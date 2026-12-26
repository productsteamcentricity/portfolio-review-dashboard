// Clauses of the return, allocation and data findings (W-201): CIO-C3 (a large line behind its benchmark on the client's own
// cash flows), CIO-D4 (one line carries the gain), CIO-D5 (a return figure to be confirmed: what is missing and its rupee
// value), CIO-D1P (the performance family's "what is right"), CIO-E1 (equity once the hybrids are counted), CIO-X3 (the
// basis the figures rest on). Views pick the finding's figures; none computes one.

import type { InsightFinding } from '../../finding.ts';
import type { C3Figures } from '../../tests/cio-c3.ts';
import type { D1PFigures } from '../../tests/cio-d1p.ts';
import type { D4Figures } from '../../tests/cio-d4.ts';
import type { D5Figures } from '../../tests/cio-d5.ts';
import type { E2Figures, E2Row } from '../../tests/cio-e2.ts';
import type { E1Figures } from '../../tests/cio-e1.ts';
import type { X3Figures } from '../../tests/cio-x3.ts';
import type { ClauseSet } from '../clauses.ts';
import { date, fundName, money, sharePct } from '../format.ts';
import { positive } from './views.ts';

// ---------------------------------------------------------------------------------------------------------- CIO-C3

export type C3View = { name: string; cr: number; pct: number; minGap: number; rupees: number; sleeve: string; /** One holding: its gap is exact, never "at least" (round 2). */ one: boolean; many: boolean; by: string };

export const c3View = (f: InsightFinding): C3View => {
  const x = f.figures as C3Figures;
  return { name: fundName(x.line.label), cr: x.line.valueCr, pct: x.line.pct, minGap: x.minGapBp, rupees: x.rupeesPerYear, sleeve: x.sleeve.toLowerCase(), one: x.holdings.length === 1, many: x.holdings.length > 1, by: x.holdings.length > 1 ? 'by at least' : 'by' };
};

export const C3_CLAUSES: ClauseSet<C3View> = {
  testId: 'CIO-C3', shape: 'gap', view: c3View, names: (v) => [v.name],
  headline: { kind: 'inr', path: 'rupees', label: 'a year behind the benchmark' },
  claim: [
    { id: 'c3.c.flows', fits: (v) => !v.one, sentences: ['{name:name}, {money:cr} or {sharepct:pct} of the portfolio, has returned at least {bps:minGap} a year less than its benchmark on the client\'s own cash flows.'] },
    { id: 'c3.c.invested', fits: (v) => !v.one, sentences: ['On the money actually invested, {name:name} trails its benchmark by {bps:minGap} or more, on {money:cr}.'] },
    { id: 'c3.c.flows1', fits: (v) => v.one, sentences: ['{name:name}, {money:cr} or {sharepct:pct} of the portfolio, has returned {bps:minGap} a year less than its benchmark on the client\'s own cash flows.'] },
    { id: 'c3.c.lags', fits: (v) => v.one, sentences: ['{name:name} lags its benchmark on the client\'s own XIRR by {bps:minGap} a year, on {sharepct:pct} of the portfolio.'] },
    { id: 'c3.c.earns', fits: (v) => v.one, sentences: ['The {money:cr} in {name:name} earns {bps:minGap} a year below its benchmark, measured on the client\'s cash flows.'] },
    { id: 'c3.c.earns2', fits: (v) => !v.one, sentences: ['The {money:cr} in {name:name} earns {bps:minGap} or more a year below its benchmark, measured on the client\'s cash flows.'] },
  ],
  implication: [
    { id: 'c3.i.gap', sentences: ['At that gap the shortfall is about {inr:rupees} a year on today\'s value.'] },
    { id: 'c3.i.holding', sentences: ['That is about {inr:rupees} a year on the current holding.'] },
    { id: 'c3.i.costs', sentences: ['On the current holding the gap costs about {inr:rupees} a year.'] },
    { id: 'c3.i.rupees', sentences: ['Measured in rupees, the lag is about {inr:rupees} a year.'] },
  ],
  dataLimited: [
    { id: 'c3.d.confirm', sentences: ['The return figure of {name:name} is flagged in the data check, so the gap is to be confirmed.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-D4

export type D4View = {
  top: string; cr: number; gain: number; total: number; share: number; rest: number | null; restOn: number | null; restInv: number | null;
  others: number | null; bm: string | null; mismatch: boolean;
};

export const d4View = (f: InsightFinding): D4View => {
  const x = f.figures as D4Figures;
  return {
    top: fundName(x.top.label), cr: x.top.valueCr, gain: x.top.gainCr, total: x.totalGainCr, share: x.top.gainShare, rest: positive(x.restGainCr),
    restOn: positive(x.restGainOnInvested), restInv: positive(x.restInvestedCr), others: positive(x.linesWithGain - 1), bm: x.top.benchmarkName, mismatch: x.benchmarkFit === 'mismatch',
  };
};

export const D4_CLAUSES: ClauseSet<D4View> = {
  testId: 'CIO-D4', shape: 'share', view: d4View, names: (v) => [v.top, v.bm ?? ''].filter((x) => x !== ''),
  headline: { kind: 'share', path: 'share', label: 'of the gain from one line' },
  claim: [
    { id: 'd4.c.supplies', sentences: ['{name:top} supplies {share:share} of the portfolio\'s gain, {money:gain} of {money:total}.'] },
    { id: 'd4.c.of', sentences: ['Of the {money:total} gained, {money:gain} comes from one holding, {name:top}.'] },
    { id: 'd4.c.carries', sentences: ['One line, {name:top}, carries {share:share} of the gain on the portfolio.'] },
    { id: 'd4.c.rests', sentences: ['The portfolio\'s gain of {money:total} rests largely on {name:top}, at {share:share} of it.'] },
  ],
  evidence: [
    { id: 'd4.e.rest', fits: (v) => (v.others ?? 0) > 1, sentences: ['The other {count:others} lines with a gain made {share:restOn} on the {money:restInv} put into them, not annualised.'] },
    // W-223: one other line is "the one other line ... put into it" (never "the other one line ... into them")
    { id: 'd4.e.rest1', fits: (v) => v.others === 1, sentences: ['The one other line with a gain made {share:restOn} on the {money:restInv} put into it, not annualised.'] },
  ],
  notes: [
    { id: 'd4.n.bm', fits: (v) => v.mismatch, sentences: ['{name:top} is measured against {name:bm}, an index of another kind.'] },
  ],
  implication: [
    { id: 'd4.i.says', sentences: ['The headline return says more about {name:top} than about the rest of the portfolio.'] },
    { id: 'd4.i.rest', sentences: ['The rest of the portfolio has gained {money:rest}.'] },
    { id: 'd4.i.reading', sentences: ['Any reading of the portfolio\'s return is, for {share:share} of the gain, a reading of {name:top}.'] },
    { id: 'd4.i.depends', sentences: ['How the portfolio is judged depends on {name:top} more than on its other holdings, which made {money:rest}.'] },
  ],
  dataLimited: [
    { id: 'd4.d.confirm', sentences: ['The return of {name:top} is flagged in the data check, so its share of the gain is to be confirmed.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-D5

export type D5View = {
  code: string; name: string; cr: number; xirr: number | null; ref: number | null; excess: number | null; bm: string | null; days: number | null; needs: string;
  issues: number;
  /** W-218 (V-199 item 1): the named holding's own value (`cr` is the finding's total, over every issue). */
  own: number; one: boolean; many: boolean;
  /** W-218 (W-216): the client whose sleeve it is, above a client's scope; null on a client scope. */
  client: string | null; sleeveOne: boolean;
};

const NEEDS: Readonly<Record<string, string>> = {
  'debt-above-yield': 'the holding\'s transactions', 'sleeve-above-yield': 'the debt flows of the IRR file',
  'benchmark-mismatch': 'the benchmark the base file assigns', 'short-period': 'the holding period behind the figure',
};
const NEEDS_MANY: Readonly<Record<string, string>> = {
  'debt-above-yield': 'the holdings\' transactions', 'benchmark-mismatch': 'the benchmarks the base file assigns', 'short-period': 'the holding periods behind the figures',
};

const d5View = (f: InsightFinding): D5View => {
  const x = f.figures as D5Figures;
  // W-218: the issue named is the one furthest out (the largest excess or gap; for a benchmark of another kind, the largest
  // value), and it carries its own money; with more than one issue the sentence gives their count and total as well
  const lead = x.issues.reduce<D5Figures['issues'][number] | undefined>((b, i) => {
    if (!b) return i;
    const k = (y: typeof i): number => (x.code === 'benchmark-mismatch' ? y.valueCr : y.excessBp ?? -Infinity);
    return k(i) > k(b) ? i : b;
  }, undefined);
  const i = lead;
  const h = f.rows.holdings.find((r) => i && i.holdingIds.includes(r.id));
  const many = x.issues.length > 1;
  const client = i?.client ?? null;
  return {
    code: x.code, name: h ? fundName(h.name) : (i?.subject ?? 'the holding'), cr: x.valueCr, xirr: i?.xirr ?? null, ref: i?.referencePct ?? null, excess: i?.excessBp ?? null,
    bm: i?.benchmarkName ?? null, days: i?.holdingDays ?? null, needs: (many ? NEEDS_MANY[x.code] : undefined) ?? NEEDS[x.code] ?? 'the input behind the figure', issues: x.issues.length,
    own: i ? i.valueCr : x.valueCr, one: !many, many, client, sleeveOne: client === null,
  };
};

const codeOne = (c: string) => (v: D5View): boolean => v.code === c && v.one;
const codeMany = (c: string) => (v: D5View): boolean => v.code === c && v.many;
export const D5_CLAUSES: ClauseSet<D5View> = {
  testId: 'CIO-D5', shape: 'pattern', view: d5View, names: (v) => [v.name, v.bm ?? '', v.client ?? ''].filter((x) => x !== ''),
  headline: { kind: 'money', path: 'cr', label: 'with a return to be confirmed' },
  claim: [
    { id: 'd5.c.yield', fits: codeOne('debt-above-yield'), sentences: ['The {sharepct:xirr} XIRR reported for {name:name}, {money:own}, is {bps:excess} above what its benchmark and the debt yields allow, so it is to be confirmed against {text:needs}.'] },
    { id: 'd5.c.yields', fits: codeMany('debt-above-yield'), sentences: ['{count:issues} debt holdings, {money:cr} together, report an XIRR above what their benchmarks and the debt yields allow, so they are to be confirmed against {text:needs}.', 'The furthest above is {name:name}, {money:own}, at {sharepct:xirr} XIRR, {bps:excess} above.'] },
    { id: 'd5.c.sleeve', fits: (v) => v.code === 'sleeve-above-yield' && v.sleeveOne, sentences: ['The debt sleeve\'s return of {sharepct:xirr} sits {bps:excess} above the yields it could earn, so it is to be confirmed against {text:needs}, {money:cr} in all.'] },
    { id: 'd5.c.sleevec', fits: (v) => v.code === 'sleeve-above-yield' && !v.sleeveOne, sentences: ['{name:client}\'s debt holdings returned {sharepct:xirr} XIRR on their pooled flows, {bps:excess} above the debt funds\' yield of {sharepct:ref}, so the figure is to be confirmed against {text:needs}, {money:cr} in all.'] },
    { id: 'd5.c.bench', fits: codeOne('benchmark-mismatch'), sentences: ['{name:name}, {money:own}, is measured against {name:bm}, an index of another kind; its comparison is to be confirmed against {text:needs}.'] },
    { id: 'd5.c.benches', fits: codeMany('benchmark-mismatch'), sentences: ['{count:issues} holdings, {money:cr} together, are measured against an index of another kind, so their comparisons are to be confirmed against {text:needs}.', 'The largest is {name:name}, {money:own}, measured against {name:bm}.'] },
    { id: 'd5.c.short', fits: codeOne('short-period'), sentences: ['The return of {name:name}, {money:own}, is annualised over {count:days} days, so it is to be confirmed against {text:needs}.'] },
    { id: 'd5.c.shorts', fits: codeMany('short-period'), sentences: ['{count:issues} returns, {money:cr} together, are annualised over less than a year, so they are to be confirmed against {text:needs}.', 'The furthest from its benchmark is {name:name}, {money:own}, annualised over {count:days} days.'] },
  ],
  implication: [
    { id: 'd5.i.until', sentences: ['Until then the {money:cr} is left out of any conclusion on returns.'] },
    { id: 'd5.i.no', sentences: ['No performance reading rests on the {money:cr} until it is settled.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-D1P

export type D1PView = { act: string; Act: string; lag: number | null; withRet: number; share: number; n: number; fundsCr: number; coverage: number };

export const D1P_CLAUSES: ClauseSet<D1PView> = {
  testId: 'CIO-D1P', shape: 'share',
  view: (f) => { const x = f.figures as D1PFigures; return { act: x.activeOnly ? 'active funds' : 'funds', Act: x.activeOnly ? 'Active funds' : 'Funds', lag: positive(x.laggardsCr), withRet: x.fundsWithReturnsCr, share: x.shareOfFunds, n: x.fundsWithReturns, fundsCr: x.fundsCr, coverage: x.coverage }; },
  names: () => [],
  headline: { kind: 'share', path: 'share', label: 'of fund money in persistent laggards' },
  claim: [
    { id: 'd1p.c.none', fits: (v) => v.lag === null, sentences: ['None of the {count:n} {text:act} read against their benchmarks, {money:withRet}, trails on more than one period.'] },
    { id: 'd1p.c.small', fits: (v) => v.lag !== null, sentences: ['{text:Act} that trail their benchmarks on more than one period hold {money:lag} of the {money:withRet} read against a benchmark, {share:share}.'] },
    { id: 'd1p.c.level', fits: (v) => v.lag === null, sentences: ['Across the {money:withRet} in {text:act} read against a benchmark, no fund is behind on more than one period.'] },
  ],
  implication: [
    { id: 'd1p.i.cover', sentences: ['The comparison covers {share:coverage} of the {money:fundsCr} in {text:act}.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-E1

export type E1View = { labelled: number; effective: number; gross: number; gap: number; hybrids: number; net: number; noSplit: number | null };

export const E1_CLAUSES: ClauseSet<E1View> = {
  testId: 'CIO-E1', shape: 'share',
  view: (f) => {
    const x = f.figures as E1Figures;
    return { labelled: x.labelledPct, effective: x.effectivePct, gross: x.effectiveGrossPct, gap: x.gapPct, hybrids: x.hybrids, net: x.hybridEquityNetCr, noSplit: positive(x.noSplitCr) };
  },
  names: () => [],
  headline: { kind: 'share', path: 'effective', label: 'of the portfolio moves with equity' },
  claim: [
    { id: 'e1.c.but', sentences: ['Equity is {sharepct:labelled} of the portfolio as labelled, but with the shares inside {count:hybrids} hybrid funds it is {sharepct:effective}.'] },
    { id: 'e1.c.carry', sentences: ['The {count:hybrids} hybrid funds carry {money:net} of equity, net of hedges, which lifts the equity share from {sharepct:labelled} to {sharepct:effective}.'] },
    { id: 'e1.c.moves', sentences: ['{sharepct:effective} of the portfolio moves with the equity market, against {sharepct:labelled} labelled equity.'] },
    { id: 'e1.c.count', sentences: ['Counting the equity inside the hybrid funds, the portfolio holds {sharepct:effective} in equity, not {sharepct:labelled}.'] },
  ],
  notes: [
    { id: 'e1.n.split', guard: 'hybrid-no-split', sentences: ['{money:noSplit} of hybrids has no split on file and is left out.'] },
  ],
  implication: [
    { id: 'e1.i.under', sentences: ['The allocation the statement shows leaves out {sharepct:gap} of the portfolio that moves with equity.'] },
    { id: 'e1.i.start', sentences: ['Any reading of risk against the profile starts from {sharepct:effective}, not {sharepct:labelled}.'] },
    { id: 'e1.i.labels', sentences: ['The hybrid funds add {money:net} of equity that the asset-class labels do not show.'] },
    { id: 'e1.i.hedge', sentences: ['Gross of hedges the figure is {sharepct:gross}, so the hedges matter to how much equity risk is held.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-E2
// W-205 (D243.3): the allocation against the profile's bands. Facts only: the rupees to the nearest edge of a band are a
// distance, never an amount to move.

export type E2View = {
  pos: boolean; profile: string; n: number; row: string; Row: string; pct: number; band: string; gapCr: number; side: string; edge: string;
  two: boolean; row2: string; pct2: number; band2: string; gap2Cr: number; side2: string;
  /** CIO-E1 linked: the hybrids' net equity, their count, and equity as labelled. */
  hyb: boolean; hybCr: number; hybrids: number; labelled: number; covers: boolean;
  aAbove: boolean; aBelow: boolean; bAbove: boolean; bBelow: boolean; onEdge: boolean; Row2: string; zero2: boolean; same2: boolean; diff2: boolean; is: string; is2: string; aNil: boolean; bNil: boolean; aWhere: string;
  /** KI-545: the edge each row is beyond, as sharePctBeside takes it; null inside the band. */
  beside: BandEdge | null; beside2: BandEdge | null;
};

const cap = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
/** The edge of its band a row is beyond: its top, or its bottom from below; null for a row inside its band. */
type BandEdge = number | { limit: number; below: true };
const edgeOf = (r: E2Row | null): BandEdge | null => (r === null || r.side === null ? null : r.side === 'above' ? r.maxPct : { limit: r.minPct, below: true });
const e2View = (f: InsightFinding): E2View => {
  const x = f.figures as E2Figures;
  const a = x.out[0] ?? x.tightest!;
  const b = x.out[1] ?? null;
  const tightSide = a.side ?? (a.maxPct - a.pct <= (a.minPct > 0 ? a.pct - a.minPct : Infinity) ? 'top' : 'bottom');
  const e1 = x.e1;
  const excessCr = x.out.find((r) => r.key === 'effEq')?.edgeCr ?? 0;
  return {
    onEdge: !x.breach && money(a.edgeCr) === money(0), pos: !x.breach, profile: x.profile, n: x.out.length, row: a.label, Row: cap(a.label), pct: a.pct, band: a.band, gapCr: a.edgeCr, side: a.side ?? '', edge: tightSide === 'above' ? 'top' : tightSide === 'below' ? 'bottom' : tightSide,
    aAbove: a.side === 'above', aBelow: a.side === 'below', bAbove: b?.side === 'above', bBelow: b?.side === 'below',
    aWhere: a.maxPct === 0 ? `, where the ${x.profile} profile allows none` : ` ${a.side === 'below' ? 'below the bottom' : 'above the top'} of the ${x.profile} profile's ${a.band} band`,
    aNil: a.maxPct === 0, bNil: b !== null && b.maxPct === 0, beside: edgeOf(a), beside2: edgeOf(b),
    is: /s$/.test(a.label) ? 'are' : 'is', is2: /s$/.test(b?.label ?? '') ? 'are' : 'is',
    same2: b !== null && money(b.edgeCr) === money(a.edgeCr), diff2: b !== null && money(b.edgeCr) !== money(a.edgeCr),
    Row2: cap(b?.label ?? ''), zero2: b !== null && sharePct(b.pct) === sharePct(0),
    two: b !== null, row2: b?.label ?? '', pct2: b?.pct ?? 0, band2: b?.band ?? '', gap2Cr: b?.edgeCr ?? 0, side2: b?.side ?? '',
    hyb: e1 !== null, hybCr: e1?.hybridEquityNetCr ?? 0, hybrids: e1?.hybrids ?? 0, labelled: e1?.labelledPct ?? 0,
    // the sleeves account for all of the excess when equity as labelled is inside the band
    covers: e1 !== null && excessCr > 0 && e1.labelledPct <= (x.out.find((r) => r.key === 'effEq')?.maxPct ?? 0),
  };
};

const e2Out = (v: E2View): boolean => !v.pos;
export const E2_CLAUSES: ClauseSet<E2View> = {
  testId: 'CIO-E2', shape: 'share', view: e2View, names: (v) => [v.profile],
  headline: { kind: 'share', path: 'pct', label: 'of the portfolio in the row furthest outside its band' },
  claim: [
    // KI-545: the share of a row outside its band prints beside the edge it is beyond, on the verdict's side (format.ts sharePctBeside)
    { id: 'e2.c.above', fits: (v) => e2Out(v) && !v.aNil && !v.two && v.side === 'above', sentences: ['{text:Row} {text:is} {sharepct:pct:beside} of the portfolio, {money:gapCr:across} above the top of the {text:band} band the {text:profile} profile sets.'] },
    { id: 'e2.c.below', fits: (v) => e2Out(v) && !v.two && v.side === 'below', sentences: ['{text:Row} {text:is} {sharepct:pct:beside} of the portfolio, {money:gapCr:across} short of the bottom of the {text:band} band the {text:profile} profile sets.'] },
    // W-205 round 2 (D246 N5): a nil band is a limit of none, never "the top of the nil band"
    { id: 'e2.c.nil', fits: (v) => e2Out(v) && v.aNil && !v.two, sentences: ['{text:Row} {text:is} {sharepct:pct:beside} of the portfolio, {money:gapCr:across}, where the {text:profile} profile allows none.'] },
    { id: 'e2.c.nil2', fits: (v) => e2Out(v) && v.aNil && v.two && !v.bNil, sentences: ['{text:Row} {text:is} {sharepct:pct:beside} of the portfolio, {money:gapCr:across}, where the {text:profile} profile allows none.', '{text:Row2} {text:is2} {sharepct:pct2:beside2}, {money:gap2Cr:across} [?bAbove above the top][?bBelow below the bottom] of its band.'] },
    { id: 'e2.c.nil2n', fits: (v) => e2Out(v) && v.aNil && v.two && v.bNil, sentences: ['{text:Row} {text:is} {sharepct:pct:beside} of the portfolio, {money:gapCr:across}, where the {text:profile} profile allows none.', '{text:Row2} {text:is2} {sharepct:pct2:beside2}, {money:gap2Cr:across}, where it allows none as well.'] },
    // two rows outside: the first with its band, the second as its own short sentence (at most four numbers a sentence)
    { id: 'e2.c.two', fits: (v) => e2Out(v) && !v.aNil && v.two && !v.zero2 && !v.bNil, sentences: ['{text:Row} {text:is} {sharepct:pct:beside} of the portfolio, {money:gapCr:across} [?aAbove above the top][?aBelow below the bottom] of the {text:band} band the {text:profile} profile sets.', '{text:Row2} {text:is2} {sharepct:pct2:beside2}, [?same2 the same amount][?diff2 {money:gap2Cr:across}] [?bAbove above the top][?bBelow below the bottom] of its band.'] },
    { id: 'e2.c.twon', fits: (v) => e2Out(v) && !v.aNil && v.two && v.bNil, sentences: ['{text:Row} {text:is} {sharepct:pct:beside} of the portfolio, {money:gapCr:across} [?aAbove above the top][?aBelow below the bottom] of the {text:band} band the {text:profile} profile sets.', '{text:Row2} {text:is2} {sharepct:pct2:beside2}, {money:gap2Cr:across}, where the profile allows none.'] },
    // W-205 round 2 (D246 N4): no second row at all: said plainly, once
    { id: 'e2.c.two0s', fits: (v) => e2Out(v) && !v.aNil && v.two && v.zero2 && v.same2, sentences: ['{text:Row} {text:is} {sharepct:pct:beside} of the portfolio, {money:gapCr:across} [?aAbove above the top][?aBelow below the bottom] of the {text:band} band the {text:profile} profile sets; with no {text:row2} at all, the portfolio is the same amount short of the bottom of the {text:row2} band.'] },
    { id: 'e2.c.two0d', fits: (v) => e2Out(v) && !v.aNil && v.two && v.zero2 && v.diff2, sentences: ['{text:Row} {text:is} {sharepct:pct:beside} of the portfolio, {money:gapCr:across} [?aAbove above the top][?aBelow below the bottom] of the {text:band} band the {text:profile} profile sets.', 'With no {text:row2} at all, the portfolio is {money:gap2Cr:across} short of the bottom of the {text:row2} band.'] },
    // W-205: a row exactly on an edge has no rupee margin to name ("Rs 0" says nothing): it is said to sit on the edge
    { id: 'e2.p.edge', fits: (v) => v.pos && v.onEdge, sentences: ['Each asset class sits inside the {text:profile} profile\'s bands; {text:row}, at {sharepct:pct}, is on the {text:edge} edge of its {text:band} band.'] },
    { id: 'e2.p.inside', fits: (v) => v.pos && !v.onEdge, sentences: ['Each asset class sits inside the {text:profile} profile\'s bands; the nearest to an edge is {text:row} at {sharepct:pct}, {money:gapCr} inside the {text:edge} of its {text:band} band.'] },
    { id: 'e2.p.margin', fits: (v) => v.pos && !v.onEdge, sentences: ['The allocation keeps to the {text:profile} profile\'s bands, {text:row} coming closest at {sharepct:pct}, {money:gapCr} from the {text:edge} of {text:band}.'] },
  ],
  evidence: [
    // CIO-E1 linked: one item, not two (D243.3)
    { id: 'e2.e.hybrid', fits: (v) => v.hyb && v.covers, sentences: ['The equity sleeves of {count:hybrids} hybrid funds, {money:hybCr} net of hedges, account for all of the equity above its band: as labelled, equity is {sharepct:labelled}.'] },
    { id: 'e2.e.hybpart', fits: (v) => v.hyb && !v.covers, sentences: ['The equity sleeves of {count:hybrids} hybrid funds, {money:hybCr} net of hedges, account for part of the equity above its band: as labelled, equity is {sharepct:labelled}.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-X3

export type X3View = { book: number; asOf: string; eq: number | null; debt: number | null; notLooked: number | null; noFee: number | null; noXirr: number | null };

export const X3_CLAUSES: ClauseSet<X3View> = {
  testId: 'CIO-X3', shape: 'pattern',
  view: (f) => {
    const x = f.figures as X3Figures;
    return { book: x.bookCr, asOf: date(x.asOf), eq: x.equityCoverage, debt: x.debtCoverage, notLooked: positive(x.notLookedThroughCr), noFee: positive(x.noFeeOnFileCr), noXirr: positive(x.noXirrCr) };
  },
  names: () => [],
  headline: { kind: 'money', path: 'book', label: 'reviewed' },
  claim: [
    { id: 'x3.c.rest', sentences: ['These figures rest on {money:book} as on {text:asOf}[, with {share:eq} of equity][ and {share:debt} of debt looked through].'] },
    { id: 'x3.c.read', sentences: ['This reading covers {money:book} as on {text:asOf}[, with {share:eq} of equity][ and {share:debt} of debt looked through].'] },
    { id: 'x3.c.asof', sentences: ['As on {text:asOf}, the figures cover {money:book}[, with {share:eq} of equity][ and {share:debt} of debt looked through].'] },
    { id: 'x3.c.all', sentences: ['Everything on this page is read on {money:book} as on {text:asOf}[, with {share:eq} of equity][ and {share:debt} of debt looked through].'] },
  ],
  notes: [
    { id: 'x3.n.nlt', sentences: ['{money:notLooked} could not be looked through.'] },
    { id: 'x3.n.fee', sentences: ['{money:noFee} of PMS and AIF has no fee on file.'] },
    { id: 'x3.n.xirr', sentences: ['{money:noXirr} carries no XIRR.'] },
  ],
};
