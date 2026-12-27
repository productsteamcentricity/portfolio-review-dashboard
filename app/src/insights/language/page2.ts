// Page 2's text ("Mutual funds: how many funds do the same job"), from page 2's data (insights/pages.ts) only: the opening
// paragraph, the line above each table (a reading of the table, not a narration of it), the reading column's labels in the
// owner's words, and the neutral line page 1 prints when the same-job family did not fire. Every figure is the data's own,
// through the one formatter; a count of rows is the length of a list the data carries.

import type { Page2Data } from '../pages.ts';
import { choose, type Phrasing } from './clauses.ts';
import { categoryName, fundName } from './format.ts';
import type { PageState } from './compose.ts';
import { newPage } from './compose.ts';
import { renderSentence, type RenderContext } from './template.ts';
import { READING_LABEL, TAG_LABEL } from './bank/index.ts';

type P2View = {
  eq: number; eqCr: number; eqShare: number; cats: number; positions: number | null; distinct: number | null; pairs: number | null;
  allBand: number | null; low: { n: number; pct: number } | null; high: { n: number; pct: number } | null; noneAtLow: boolean;
  regular: number | null; disclosed: number | null; disclosedBps: number | null; noFee: number | null;
  topCat: { name: string; n: number; cr: number; share: number } | null;
  topPair: { a: string; b: string; pct: number; sameMarket: boolean } | null;
  company: { label: string; n: number; cr: number } | null;
  small: { n: number; cr: number } | null;
  twoPlans: string | null; twoDists: string | null;
  r0: { name: string; reads: string } | null;
  /** W-205: funds with a holdings list (the base of the pairs), named when it is not every fund; hybrid funds left out of the pairs. */
  withList: number; partList: boolean; hybridsOut: number | null; hybridName: string; onePair: boolean;
};

const READS: Readonly<Record<string, string>> = {
  'earns-its-place': `reads ${READING_LABEL['earns-its-place']}`, average: `reads ${READING_LABEL.average}`, review: `reads ${READING_LABEL.review}`,
  role: `is a ${READING_LABEL.role}`, unscored: `has ${READING_LABEL.unscored}`,
};

function viewOf(p: Page2Data): { v: P2View; names: string[] } {
  const label = new Map<string, string>();
  for (const c of p.categories) for (const f of c.funds) label.set(f.key, fundName(f.label));
  if (p.charts.heatmap) p.charts.heatmap.funds.forEach((k, i) => label.set(k, fundName(p.charts.heatmap!.labels[i]!)));
  const nm = (k: string): string => label.get(k) ?? fundName(k);
  const bands = p.pairBands;
  const all = [...bands].reverse().find((b) => p.pairsTotal > 0 && b.pairs === p.pairsTotal);
  const lo = bands[0];
  const hiB = bands[bands.length - 1];
  const cat = p.categories[0];
  const pair = p.topPairs[0];
  const co = p.commonCompanies[0];
  const r0 = p.readings[0];
  const dup = (rows: Page2Data['duplicates']['twoPlans']): string | null => (rows[0]?.[0] ? fundName(rows[0][0].name) : null);
  const v: P2View = {
    eq: p.equityFunds.count, eqCr: p.equityFunds.valueCr, eqShare: p.equityFunds.shareOfBookPct, cats: p.charts.category.rowCount,
    positions: p.positions?.positions ?? null, distinct: p.positions?.distinct ?? null, pairs: p.pairsTotal > 0 ? p.pairsTotal : null,
    allBand: all ? all.bandPct : null, low: lo && lo.pairs > 0 ? { n: lo.pairs, pct: lo.bandPct } : null,
    high: hiB && lo && hiB !== lo && hiB.pairs > 0 ? { n: hiB.pairs, pct: hiB.bandPct } : null, noneAtLow: lo !== undefined && lo.pairs === 0 && p.pairsTotal > 0,
    regular: p.cost.regularGap && p.cost.regularGap.rupeesPerYear > 0 ? p.cost.regularGap.rupeesPerYear : null,
    disclosed: p.cost.disclosed && p.cost.disclosed.rupeesPerYear > 0 ? p.cost.disclosed.rupeesPerYear : null,
    disclosedBps: p.cost.disclosed?.bpsOfPriced ?? null, noFee: p.cost.disclosed && p.cost.disclosed.noFeeOnFileCr > 0 ? p.cost.disclosed.noFeeOnFileCr : null,
    topCat: cat && cat.category.trim().toLowerCase() !== 'category not given' ? { name: categoryName(cat.category), n: cat.funds.length, cr: cat.valueCr, share: cat.shareOfEquityFundsPct } : null,
    topPair: pair ? { a: nm(pair.a), b: nm(pair.b), pct: pair.pct, sameMarket: pair.kind === 'index-active' } : null,
    company: co ? { label: co.label, n: co.via.length, cr: co.totalCr } : null,
    small: p.subScale.lines.length > 0 ? { n: p.subScale.lines.length, cr: p.subScale.valueCr } : null,
    twoPlans: dup(p.duplicates.twoPlans), twoDists: dup(p.duplicates.twoDistributors),
    withList: p.equityFunds.withList, partList: p.equityFunds.withList < p.equityFunds.count, hybridsOut: (p.hybridsLeftOut ?? 0) > 0 ? p.hybridsLeftOut! : null, hybridName: fundName(p.hybridsLeftOutLabels?.[0] ?? ''), onePair: p.pairsTotal === 1,
    r0: r0 && p.readings.some((r) => r.reading === 'earns-its-place' || r.reading === 'average' || r.reading === 'review') ? { name: nm(r0.fund), reads: READS[r0.reading]! } : null,
  };
  const names = [...label.values(), ...p.categories.map((c) => categoryName(c.category)), ...p.commonCompanies.map((c) => c.label), ...(v.twoPlans ? [v.twoPlans] : []), ...(v.twoDists ? [v.twoDists] : [])];
  return { v, names };
}

type Ph = ReadonlyArray<Phrasing<P2View>>;
const LEAD: Ph = [
  { id: 'p2.l.one', fits: (v) => v.cats === 1, sentences: ['{count:eq} equity funds hold {money:eqCr}, {sharepct:eqShare} of the portfolio, all in one category.'] },
  { id: 'p2.l.hold', fits: (v) => v.cats > 1, sentences: ['{count:eq} equity funds hold {money:eqCr}, {sharepct:eqShare} of the portfolio, across {count:cats} categories.'] },
  { id: 'p2.l.spread', fits: (v) => v.cats > 1, sentences: ['The {money:eqCr} in equity funds, {sharepct:eqShare} of the portfolio, is spread over {count:eq} funds in {count:cats} categories.'] },
];
/** CR-0036: the equity look-through's own count, the one every page and slide states. */
const HOLDINGS: Ph = [
  { id: 'p2.h.resolve', sentences: ['The {count:positions} stock positions of the portfolio\'s equity resolve to {count:distinct} companies.'] },
  { id: 'p2.h.between', sentences: ['The portfolio\'s equity is {count:positions} stock positions in {count:distinct} companies.'] },
];
const OVERLAP: Ph = [
  { id: 'p2.o.all', fits: (v) => v.allBand !== null, sentences: ['All {count:pairs} fund pairs share {pct:allBand} or more of their holdings[?partList , on the {count:withList} funds with a holdings list].'] },
  { id: 'p2.o.some', fits: (v) => v.allBand === null, sentences: ['{count:low.n} of the {count:pairs} fund pairs share {pct:low.pct} or more of their holdings[, {count:high.n} of them {pct:high.pct} or more][?partList , on the {count:withList} funds with a holdings list].'] },
  { id: 'p2.o.of', fits: (v) => v.allBand === null, sentences: ['Of the {count:pairs} fund pairs, {count:low.n} share {pct:low.pct} or more of their holdings[ and {count:high.n} share {pct:high.pct} or more][?partList , on the {count:withList} funds with a holdings list].'] },
  { id: 'p2.o.none', fits: (v) => v.noneAtLow && !v.onePair, sentences: ['None of the {count:pairs} fund pairs shares more than a small part of its holdings[?partList , on the {count:withList} funds with a holdings list].'] },
  { id: 'p2.o.one', fits: (v) => v.noneAtLow && v.onePair, sentences: ['The one fund pair, {name:topPair.a} and {name:topPair.b}, shares no more than a small part of its holdings.'] },
];
/** W-205 (review item 7): the pairs are those compared (insights/shared.ts comparedPairs), as page 1 reads them; the page says what it leaves out. */
const LEFT_OUT: Ph = [
  { id: 'p2.x.hybrid1', fits: (v) => v.hybridsOut === 1, sentences: ['Pairs with {name:hybridName}, the one hybrid fund with a company list, are left out here, as on page 1.'] },
  { id: 'p2.x.hybrid', fits: (v) => v.hybridsOut !== null && v.hybridsOut > 1, sentences: ['Pairs with any of the {count:hybridsOut} hybrid funds with a company list are left out here, as on page 1.'] },
];
const COST: Ph = [
  { id: 'p2.c.of', sentences: ['Of about {inr:disclosed} a year in disclosed fund costs, {inr:regular} is the premium of Regular over Direct plans, going by the scheme names.'] },
  { id: 'p2.c.premium', sentences: ['Regular plans, going by the scheme names, cost {inr:regular} a year more than Direct across the funds.'] },
];
const LINE_CATEGORY: Ph = [
  { id: 'p2.t.all', fits: (v) => v.topCat !== null && v.topCat.n === v.eq && v.eq > 1, sentences: ['All {count:eq} equity funds are {name:topCat.name} funds.'] },
  { id: 'p2.t.cat', fits: (v) => (v.topCat?.n ?? 0) > 1 && v.topCat!.n < v.eq, sentences: ['{count:topCat.n} of the {count:eq} equity funds are {name:topCat.name} funds, with {sharepct:topCat.share} of the equity fund money.'] },
  { id: 'p2.t.cat1', fits: (v) => (v.topCat?.n ?? 0) === 1, sentences: ['The largest category, {name:topCat.name}, is a single fund with {sharepct:topCat.share} of the equity fund money.'] },
];
const LINE_PAIRS: Ph = [
  { id: 'p2.t.pair', sentences: ['The closest pair, {name:topPair.a} and {name:topPair.b}, shares {pct:topPair.pct} of its holdings[?topPair.sameMarket , an index fund beside an active one and so the same market][, and {count:high.n} pairs are at {pct:high.pct} or more].'] },
];
const LINE_COMPANIES: Ph = [
  { id: 'p2.t.co', sentences: ['{name:company.label} sits in {count:company.n} of the funds, {money:company.cr} of exposure through them.'] },
];
const LINE_SMALL: Ph = [
  { id: 'p2.t.small', sentences: ['{count:small.n} holdings, {money:small.cr} in all, sit below the sub-scale floors.'] },
];
const LINE_COST: Ph = [
  { id: 'p2.t.cost', sentences: ['Disclosed fund costs come to about {inr:disclosed} a year on the funds priced, {bps:disclosedBps} of the value priced[, with {money:noFee} of PMS and AIF carrying no fee on file].'] },
];
const LINE_READINGS: Ph = [
  { id: 'p2.t.read', sentences: ['{name:r0.name}, the largest equity fund, {text:r0.reads}.'] },
];
const LINE_DUPS: Ph = [
  { id: 'p2.t.plans', sentences: ['{name:twoPlans} is held in both plans, as the scheme names state them.'] },
];
const LINE_DISTS: Ph = [
  { id: 'p2.t.dists', sentences: ['{name:twoDists} is bought through more than one distributor.'] },
];

/** PMS and AIF strategies, named once with their value (the Moderator's 9). */
function notMfLine(p: Page2Data, names: string[]): string | null {
  const n = p.notMutualFunds;
  if (!n || n.count === 0) return null;
  const tpl = n.count === 1 ? 'One PMS or AIF strategy, {money:cr}, is not a mutual fund and is read on its own page.' : '{count:n} PMS and AIF strategies, {money:cr}, are not mutual funds and are read on their own page.';
  return renderSentence(tpl, { n: n.count, cr: n.valueCr }, { items: {}, names })?.text ?? null;
}

export type Page2Text = {
  opening: string;
  lines: { category: string | null; topPairs: string | null; commonCompanies: string | null; subScale: string | null; duplicates: string[]; cost: string | null; readings: string | null; notMutualFunds?: string | null };
  /** The reading column: the owner's label per fund, and the tags beside it. */
  readingLabels: Array<{ fund: string; label: string; tags: string[] }>;
  names: string[];
};

/** Page 2's text. `seed` is the scope key (a stable choice per scope); `page` the page state when the page shares it. */
export function page2Text(p: Page2Data, seed: string, page: PageState = newPage()): Page2Text {
  const { v, names } = viewOf(p);
  const ctx: RenderContext = { items: {}, names };
  const pick = (ps: Ph, role: string): string | null => {
    const c = choose(ps, v, `page2|${seed}|${role}`, ctx, (x) => !page.used.has(x.id));
    if (!c) return null;
    page.used.add(c.id);
    return c.sentences.map((s) => s.text).join(' ');
  };
  const opening = p.mode === 'page'
    ? [pick(LEAD, 'lead'), pick(HOLDINGS, 'holdings'), pick(OVERLAP, 'overlap'), v.disclosed !== null && v.regular !== null ? pick(COST, 'cost') : pick(COST.slice(1), 'cost')]
    : [pick(LEAD, 'lead'), pick(HOLDINGS, 'holdings')];
  return {
    opening: opening.filter((s): s is string => s !== null).join(' '),
    lines: {
      category: pick(LINE_CATEGORY, 'category'), // W-205 (review item 7): the line of the closest pairs says which pairs are left out (the opening stays within four sentences)
      topPairs: ((t) => (t === null ? null : [t, pick(LEFT_OUT, 'leftout')].filter((x): x is string => x !== null).join(' ')))(pick(LINE_PAIRS, 'pairs')), commonCompanies: pick(LINE_COMPANIES, 'companies'),
      subScale: pick(LINE_SMALL, 'small'), duplicates: [pick(LINE_DUPS, 'plans'), pick(LINE_DISTS, 'dists')].filter((s): s is string => s !== null),
      cost: v.regular !== null && v.disclosed !== null ? null : pick(LINE_COST, 'costline'), readings: pick(LINE_READINGS, 'readings'),
      notMutualFunds: notMfLine(p, names),
    },
    readingLabels: p.readings.map((r) => ({ fund: r.fund, label: READING_LABEL[r.reading], tags: r.tags.map((t) => TAG_LABEL[t]) })),
    names,
  };
}

/** Page 1's neutral line for the same-job family when it did not fire (FRAMEWORK b item 7): the data's own figures. */
export function sameJobNeutralLine(p: Page2Data): string | null {
  const { v, names } = viewOf(p);
  const r = renderSentence('The portfolio\'s equity is in {count:distinct} companies, with no repetition across the {count:eq} equity funds large enough to mark duplication.', v, { items: {}, names });
  return r ? r.text : null;
}

/** Page 1's neutral line for the fund-quality family when it did not fire: no equity fund can be read yet. */
export function qualityNeutralLine(p: Page2Data): string | null {
  if (p.readings.length === 0 || p.readings.some((r) => r.reading !== 'unscored' && r.reading !== 'role')) return null;
  const { v, names } = viewOf(p);
  const r = renderSentence(v.eq === 2 ? 'Neither of the two equity funds can be read against peers yet: no category comparison, and no return comparable with a benchmark, is on file for them.' : 'None of the {count:eq} equity funds can be read against peers yet: no category comparison, and no return comparable with a benchmark, is on file for them.', v, { items: {}, names });
  return r ? r.text : null;
}

/** The neutral line of a quiet family (compose.ts page1Items' NeutralWriter). */
export const neutralLineOf = (family: string, p: Page2Data): string | null =>
  family === 'same-job' ? sameJobNeutralLine(p) : family === 'quality' ? qualityNeutralLine(p) : null;
