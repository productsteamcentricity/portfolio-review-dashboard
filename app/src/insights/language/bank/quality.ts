// Clauses of the performance and quality findings: CIO-D1 (persistent laggards by value), CIO-D2 (the readings, in the
// owner's labels only), CIO-X1 (weight against quality). The size of the gap picks the verb (bands of 50 and 150 basis
// points, presentational choices of the worker); whether the gap is widest over the latest year picks the connective.

import type { InsightFinding } from '../../finding.ts';
import type { Reading, ReadingRow } from '../../readings.ts';
import type { D1Figures, LaggardRow } from '../../tests/cio-d1.ts';
import type { D2Figures } from '../../tests/cio-d2.ts';
import type { X1Figures } from '../../tests/cio-x1.ts';
import type { ClauseSet } from '../clauses.ts';
import { tenorWord } from '../format.ts';
import { labelOf, positive, rowNames, tenorsText } from './views.ts';
import { MAX_NUMBERS } from '../lint.ts';
import { isTrackerFundOfFunds } from '../../../engine/returns/own-index.ts';

/** The owner's labels (18 Dec 2026): the only readings ever printed. */
export const READING_LABEL: Readonly<Record<Reading, string>> = Object.freeze({
  'earns-its-place': 'Consistent outperformer', average: 'In line with peers', review: 'Persistent underperformer',
  role: 'Strategic allocation', unscored: 'Insufficient history',
});
export const TAG_LABEL: Readonly<Record<ReadingRow['tags'][number], string>> = Object.freeze({ duplicate: 'Overlapping exposure', 'too-small': 'Sub-scale position' });
export const OWNER_LABELS: readonly string[] = [...Object.values(READING_LABEL), ...Object.values(TAG_LABEL)];

// ---------------------------------------------------------------------------------------------------------- CIO-D1

type Lag = { name: string; bm: string; gaps: Array<{ v: number }>; tenors: string; max: number; widestRecent: boolean };
export type D1View = {
  sleeve: string; n: number; cr: number; share: number; rupees: number; rupeeTenor: string; single: boolean; many: boolean;
  l0: Lag; top: Lag[]; wide: boolean; narrow: boolean; names: string[];
  /** The gaps the listed laggards print together. */
  topGaps: number;
};

const TENOR_ORDER = ['1Y', '3Y', '5Y'] as const;
function lagOf(f: InsightFinding, l: LaggardRow): Lag {
  const ts = TENOR_ORDER.filter((t) => l.lagging.includes(t));
  const gaps = ts.map((t) => l.gapsBps[t]!);
  const max = Math.max(...gaps);
  return {
    name: labelOf(f, l.fund), bm: l.benchmark ?? 'its benchmark', gaps: gaps.map((v) => ({ v })), tenors: tenorsText(ts), max,
    widestRecent: ts.length >= 2 && ts[0] === '1Y' && gaps[0] === max && gaps.slice(1).every((g) => g < max),
  };
}

export const D1_CLAUSES: ClauseSet<D1View> = {
  testId: 'CIO-D1', shape: 'gap',
  view: (f) => {
    const x = f.figures as D1Figures;
    const lags = x.laggards.map((l) => lagOf(f, l));
    const max = Math.max(...lags.map((l) => l.max));
    return {
      sleeve: x.sleeve.toLowerCase(), n: x.funds, cr: x.laggardsCr, share: x.shareOfBook, rupees: x.rupeesPerYear,
      rupeeTenor: tenorWord(x.laggards[0]?.rupeeTenor ?? '3Y'), single: lags.length === 1, many: lags.length > 1, l0: lags[0]!, top: lags.slice(0, 2), topGaps: lags.slice(0, 2).reduce((a, l) => a + l.gaps.length, 0),
      wide: max >= 150, narrow: max <= 50, names: [...rowNames(f), ...lags.map((l) => l.bm)],
    };
  },
  names: (v) => v.names,
  headline: { kind: 'inr', path: 'rupees', label: 'a year behind the benchmark' },
  items: { bp: '{bpsn:v}', lag: '{name:name} trails {name:bm} by {list:gaps:bp} basis points over {text:tenors}' },
  claim: [
    { id: 'd1.c.well', fits: (v) => v.single && v.wide, sentences: ['{name:l0.name}, {money:cr}[ ({share:share})], falls well behind {name:l0.bm}, by {list:l0.gaps:bp} basis points over {text:l0.tenors}.'] },
    { id: 'd1.c.trails', fits: (v) => v.single && !v.wide && !v.narrow, sentences: ['{name:l0.name}, {money:cr}[ ({share:share})], trails {name:l0.bm} by {list:l0.gaps:bp} basis points over {text:l0.tenors}.'] },
    { id: 'd1.c.just', fits: (v) => v.single && v.narrow, sentences: ['{name:l0.name}, {money:cr}, sits just behind {name:l0.bm}, by {list:l0.gaps:bp} basis points over {text:l0.tenors}.'] },
    { id: 'd1.c.against', fits: (v) => v.single && !v.narrow, sentences: ['Against {name:l0.bm}, its benchmark, {name:l0.name} is behind by {list:l0.gaps:bp} basis points over {text:l0.tenors}[, on {money:cr}].'] },
    { id: 'd1.c.many', fits: (v) => !v.single && v.topGaps <= MAX_NUMBERS, sentences: ['{count:n} {text:sleeve} funds, {money:cr}[ ({share:share})], trail their benchmarks on more than one period.', '{list:top:lag}.'] },
    // W-223: two laggards whose gaps come to more than four numbers take a sentence each (the cap of four a sentence)
    { id: 'd1.c.many2', fits: (v) => !v.single && v.top.length === 2 && v.topGaps > MAX_NUMBERS, sentences: ['{count:n} {text:sleeve} funds, {money:cr}[ ({share:share})], trail their benchmarks on more than one period.', '{name:top.0.name} trails {name:top.0.bm} by {list:top.0.gaps:bp} basis points over {text:top.0.tenors}.', '{name:top.1.name} trails {name:top.1.bm} by {list:top.1.gaps:bp} basis points over {text:top.1.tenors}.'] },
  ],
  implication: [
    { id: 'd1.i.worth', fits: (v) => !v.narrow, sentences: ['On the {text:rupeeTenor}-year gap the shortfall is worth about {inr:rupees} a year on the current holding.'] },
    { id: 'd1.i.priced', fits: (v) => !v.narrow, sentences: ['Priced at the {text:rupeeTenor}-year gap, that is about {inr:rupees} a year on today\'s holding.'] },
    { id: 'd1.i.small', fits: (v) => v.narrow, sentences: ['The shortfall is persistent but small: about {inr:rupees} a year on today\'s value.'] },
  ],
  discussion: [
    { id: 'd1.d.one', fits: (v) => v.single, sentences: ['Whether the gap to {name:l0.bm} reflects the manager or a benchmark that does not fit the mandate is the matter to settle first.'] },
    { id: 'd1.d.fit', fits: (v) => v.single, sentences: ['How well {name:l0.bm} fits the mandate of {name:l0.name} decides whether the gap is a verdict on the manager.'] },
    { id: 'd1.d.many', fits: (v) => !v.single && v.n > 1, sentences: ['Whether the gaps reflect the managers or benchmarks that do not fit the mandates is the matter to settle across the {money:cr}.'] },
  ],
  moderate: [
    { id: 'd1.m.cover', sentences: ['The returns are as reported and cover {share:coverage} of the {text:sleeve} fund money.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-D2

/** byRank (W-223): every fund of the group is read on a category rank (the analyst's pack), so "category" may be said. */
type Group = { n: number; cr: number | null; share: number; funds: Array<{ name: string }>; verb: string; has: string; it: string; byRank: boolean };
export type D2View = { pos: boolean; total: number; n: number; top: Group; mid: Group; low: Group; role: Group; /** CR-0044: one of them is a fund of funds that holds index funds or ETFs. */ roleFof: boolean; none: Group; rankedN: number | null; names: string[] };

export const D2_CLAUSES: ClauseSet<D2View> = {
  testId: 'CIO-D2', shape: 'split',
  view: (f) => {
    const x = f.figures as D2Figures;
    const g = (k: Reading): Group => {
      const b = x.byReading[k];
      const rows = x.readings.filter((r) => r.reading === k);
      const funds = rows.map((r) => ({ name: labelOf(f, r.fund) }));
      return { n: b.funds, cr: positive(b.cr), share: b.share, funds, verb: b.funds === 1 ? 'reads' : 'read', has: b.funds === 1 ? 'has' : 'have', it: b.funds === 1 ? 'the fund' : 'the funds', byRank: rows.length > 0 && rows.every((r) => r.basis === 'rank') };
    };
    const ranked = f.guards.find((q) => q.code === 'rank-date');
    return { pos: f.severity === 'positive', total: x.fundsCr, n: x.funds, top: g('earns-its-place'), mid: g('average'), low: g('review'), role: g('role'), roleFof: f.rows.funds.some((r) => isTrackerFundOfFunds(r.category, r.label) && x.readings.some((y) => y.fund === r.key && y.reading === 'role')), none: g('unscored'), rankedN: ranked ? ranked.subjects.length : null, names: rowNames(f) };
  },
  names: (v) => v.names,
  headline: { kind: 'share', path: 'low.share', label: 'of equity fund money read Persistent underperformer' },
  items: { nm: '{name:name}' },
  claim: [
    { id: 'd2.c.lead', fits: (v) => !v.pos && v.low.n === 1 && v.low.byRank, sentences: ['{list:low.funds:nm}, {money:low.cr}, is a Persistent underperformer against its category, {share:low.share} of the equity fund money.'] },
    { id: 'd2.c.leads', fits: (v) => !v.pos && v.low.n > 1 && v.low.byRank, sentences: ['{list:low.funds:nm}, {money:low.cr} together, are Persistent underperformers against their categories, {share:low.share} of the equity fund money.'] },
    // W-223: a reading made from the benchmark returns says so, and names no category or peers
    { id: 'd2.c.leadr', fits: (v) => !v.pos && v.low.n === 1 && !v.low.byRank, sentences: ['{list:low.funds:nm}, {money:low.cr}, reads Persistent underperformer on its returns against its benchmark, {share:low.share} of the equity fund money.'] },
    { id: 'd2.c.leadsr', fits: (v) => !v.pos && v.low.n > 1 && !v.low.byRank, sentences: ['{list:low.funds:nm}, {money:low.cr} together, read Persistent underperformer on their returns against their benchmarks, {share:low.share} of the equity fund money.'] },
    { id: 'd2.c.sits', fits: (v) => !v.pos && v.low.n > 0, sentences: ['{money:low.cr} of the {money:total} in equity funds, {share:low.share}, is in {text:low.it} read as Persistent underperformer: {list:low.funds:nm}.'] },
    { id: 'd2.c.better', fits: (v) => v.pos && v.low.n > 0 && v.top.n > 0, sentences: ['{list:top.funds:nm}, {money:top.cr} or {share:top.share} of the equity fund money, {text:top.verb} Consistent outperformer; only {list:low.funds:nm}, {money:low.cr}, {text:low.verb} Persistent underperformer.'] },
    { id: 'd2.c.none', fits: (v) => v.low.n === 0 && v.top.n > 0, sentences: ['No equity fund reads Persistent underperformer; {money:top.cr}, {share:top.share} of the equity fund money, is in Consistent outperformers.'] },
    { id: 'd2.c.none2', fits: (v) => v.low.n === 0 && v.top.n === 0, sentences: ['No equity fund reads Persistent underperformer across the {money:total} in equity funds.'] },
  ],
  evidence: [
    { id: 'd2.e.top', fits: (v) => !v.pos && v.low.n > 0, sentences: ['{list:top.funds:nm} {text:top.verb} Consistent outperformer, {money:top.cr} ({share:top.share})[, and {money:mid.cr} is In line with peers].'] },
    { id: 'd2.e.other', fits: (v) => !v.pos && v.low.n > 0, sentences: ['On the other side, {list:top.funds:nm}, {money:top.cr}, {text:top.verb} Consistent outperformer[, with {money:mid.cr} In line with peers].'] },
  ],
  notes: [
    { id: 'd2.n.none', guard: 'unscored-not-weak', sentences: ['{list:none.funds:nm}, {money:none.cr}, {text:none.has} Insufficient history, which is no verdict on {text:none.it}.'] },
    { id: 'd2.n.rolefof', fits: (v) => v.roleFof, sentences: ['{money:role.cr} in index funds and in funds of funds that hold them is a Strategic allocation and is not judged against peers.'] },
    { id: 'd2.n.role', fits: (v) => !v.roleFof, sentences: ['{money:role.cr} in index funds is a Strategic allocation and is not judged against peers.'] },
    { id: 'd2.n.cover', fits: (v) => v.cls !== 'high', sentences: ['The readings, on the latest category comparison on file where there is one, cover {share:coverage} of the equity fund money.'] },
    { id: 'd2.n.date', guard: 'rank-date', fits: (v) => v.cls === 'high', sentences: ['{count:rankedN} of the readings rest on the latest category comparison on file.'] },
  ],
  implication: [
    { id: 'd2.i.split', fits: (v) => !v.pos && v.low.n > 0 && v.top.n > 0, sentences: ['The split matters more than the count: {money:top.cr} in the better reading against {money:low.cr} in the poorer one.'] },
    { id: 'd2.i.bottom', fits: (v) => !v.pos && v.low.n > 0 && v.top.n === 0, sentences: ['{share:low.share} of the equity fund money sits in the bottom reading and bears on the result in that proportion.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-X1

export type X1View = { judged: number; rankedN: number | null; largest: boolean; largestName: string; largestCr: number | null; medianCr: number; strong: Array<{ name: string }>; review: Array<{ name: string }>; reviewVerb: string; share: number; names: string[] };

export const X1_CLAUSES: ClauseSet<X1View> = {
  testId: 'CIO-X1', shape: 'pattern',
  view: (f) => {
    const x = f.figures as X1Figures;
    const ranked = f.guards.find((q) => q.code === 'rank-date');
    return {
      judged: x.judged ?? 0, rankedN: ranked ? ranked.subjects.length : null, largest: x.pattern === 'largest-is-review', largestName: labelOf(f, x.largest), largestCr: f.rows.funds.find((r) => r.key === x.largest)?.valueCr ?? null,
      medianCr: x.medianCr, strong: x.strong.map((k) => ({ name: labelOf(f, k) })), review: x.review.filter((k) => f.subjects.includes(k)).map((k) => ({ name: labelOf(f, k) })),
      reviewVerb: x.review.filter((k) => f.subjects.includes(k)).length === 1 ? 'reads' : 'read', share: f.affectedShare, names: rowNames(f),
    };
  },
  names: (v) => v.names,
  headline: { kind: 'share', path: 'share', label: 'of the portfolio' },
  items: { nm: '{name:name}' },
  claim: [
    { id: 'x1.c.largest', fits: (v) => v.largest, sentences: ['The largest equity fund, {name:largestName}, holds {money:largestCr} and reads Persistent underperformer.'] },
    { id: 'x1.c.both', fits: (v) => v.largest, sentences: ['{name:largestName} is both the largest equity fund, at {money:largestCr}, and a Persistent underperformer.'] },
    { id: 'x1.c.small', fits: (v) => !v.largest, sentences: ['The Consistent outperformers, {list:strong:nm}, each hold less than the median fund\'s {money:medianCr}, while {list:review:nm} at or above it {text:reviewVerb} Persistent underperformer.'] },
  ],
  evidence: [
    { id: 'x1.e.median', fits: (v) => v.largest && v.judged >= 3, sentences: ['The median equity fund holds {money:medianCr}.'] },
  ],
  notes: [
    { id: 'x1.n.date', guard: 'rank-date', sentences: ['{count:rankedN} funds are read on the latest category comparison on file.'] },
  ],
  implication: [
    { id: 'x1.i.cheque', fits: (v) => v.largest, sentences: ['The poorest reading carries the largest cheque, {share:share} of the portfolio.'] },
    { id: 'x1.i.against', fits: (v) => !v.largest, sentences: ['The weight of the money runs against the readings: {share:share} of the portfolio sits in the funds named.'] },
  ],
};
