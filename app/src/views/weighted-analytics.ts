// CR-0052: the value-weighted analytics of a portfolio's funds, now and after the plan, by one function, so that every slide, the
// workbook and a sentence that quote "the weighted 3Y return" quote the same figure.
//
//   - A row's figure is sum(market value x figure) / sum(market value) over the row's holdings that HAVE the figure; `covered` is the
//     share of the row's value they are. A holding without it is left out, never counted as zero; a row with none is null (a dash).
//   - 1Y, 3Y and 5Y: the trailing returns of the performance tables, each holding at its own plan (engine/returns/quants.ts
//     portfolioQuants, so the total is the weighted average return of section 5). A weighted average of today's holdings, not the
//     return the investor earned.
//   - Beta, standard deviation, alpha, Sortino, Sharpe, downside capture and the 3Y average rolling return: the risk table as MF
//     Analysis reads it (engine/mf-analysis.ts, a fund under five years without them), equity funds only: the table holds no other.
//     A weighted average of ratios is an APPROXIMATION of the portfolio's own ratio: it leaves out what the funds' different paths
//     take off the risk. So a volatility is rather too high, and a Sharpe or Sortino ratio rather too low; beta, alpha and
//     downside capture are each measured against the index of the fund's category, so an average mixes benchmarks.
//   - The score: the MF Screener pack's, only when the analyst loaded one (D-026); without it `hasScore` is false.
//   - PMS, AIF, shares and bonds have a value and a share only: their returns are of other sources and methods.
// Pure: every input is an argument.

import type { Holding } from '../model/holding.ts';
import type { AssetAllocation, AssetKey, Review } from '../model/review.ts';
import type { PerformanceResult } from '../engine/returns/performance.ts';
import type { EquityLookthrough, ReviewLookthrough } from '../model/lookthrough.ts';
import type { AfterPlan } from './rebalancing-after.ts';
import type { DayNumber } from '../model/value.ts';
import { portfolioQuants } from '../engine/returns/quants.ts';
import { inMfBook } from '../engine/aggregate/amc.ts';
import { isIndexHolding } from '../engine/returns/index-holding.ts';
import { CAT_ORDER, isN, mfAnalysis, mfaFundOf, type MfaInput } from '../engine/mf-analysis.ts';
import { indexOverlap, type IndexProxy } from '../engine/lookthrough/index-proxy.ts';
import { schemeKey, schemeName } from '../engine/match/scheme-key.ts';
import { plainText } from './format.ts';
import { fundCategory } from './fund-category.ts';
import { moneyTotal } from '../engine/aggregate/sum.ts';
import { NOT_CLASSIFIED } from '../engine/scenario.ts';
import { fundBookKnownOf } from '../commentary/net-equity.ts';

/** The weighted figures, in the order of the table's columns. Percent numbers but beta, sortino and sharpe. */
export const WEIGHTED_METRICS = ['score', 'r1y', 'r3y', 'r5y', 'beta', 'sd', 'alpha', 'sortino', 'sharpe', 'dc', 'roll3y'] as const;
export type WeightedMetric = (typeof WEIGHTED_METRICS)[number];
const RATIOS = ['beta', 'sd', 'alpha', 'sortino', 'sharpe', 'dc'] as const;

/** A weighted figure: its value, not rounded, and the share (above 0, to 1) of the row's value whose holdings have it. */
export type WeightedFigure = { v: number; covered: number };
/** The names of these figures on every slide that prints them: the trailing three-year return, the average rolling one, and the Sharpe ratio,
 * which the risk table gives for the three years to its date. */
export const RETURN_LABEL = { r3y: '3Y return (weighted)', roll3y: '3Y rolling return (weighted)' } as const;
export const SHARPE_LABEL = '3Y Sharpe ratio (weighted)';
/** Two weighted figures are compared only when the shares of the value they cover differ by no more than this, in percent of the line's value. */
export const COVERAGE_GAP = 10;
export const comparable = (a: { covered: number } | null, b: { covered: number } | null): boolean => a !== null && b !== null && Math.abs(a.covered - b.covered) * 100 <= COVERAGE_GAP + 1e-9;
export type WeightedFigures = Record<WeightedMetric, WeightedFigure | null>;
/** What the plan does with a fund, read off its value before and after; null: nothing. */
export type FundMove = 'exit' | 'reduced' | 'topup' | 'new';

/** A line of the category table: an asset class, a category inside equity, or the total. `funds`: schemes, each once; 0: no fund;
 * null: a holding of the line may be a mutual fund, and it is not known (commentary/net-equity.ts fundBookKnown, D442). */
export type AnalyticsRow = { level: 'asset' | 'category' | 'total'; key: string; asset: AssetKey | null; label: string; funds: number | null; cr: number; pct: number; m: WeightedFigures };
/** A fund (each scheme once), or a holding that is not a fund (`fund: false`). */
export type AnalyticsFund = { key: string; name: string; fund: boolean; passive: boolean; asset: AssetKey; category: string; cr: number; pct: number; m: WeightedFigures; move: FundMove | null };
export type WeightedAnalytics = {
  /** Asset classes in the review's order, equity followed by its categories; the total last. */
  rows: AnalyticsRow[];
  total: AnalyticsRow;
  /** In the order of the categories, the largest first inside each. */
  funds: AnalyticsFund[];
  hasScore: boolean;
  /** The as-on dates of the returns used, and the risk table's date as it is written; '' when no ratio is used. */
  returnDates: DayNumber[];
  riskDate: string;
  /** A Direct-plan holding has ratios: they are the scheme's record, which is the Regular plan's nearly always. */
  directRatios: boolean;
  /** A Direct plan has no score though a pack is loaded: the pack scores the Regular plan. */
  directUnscored?: boolean;
  /** After the plan: a scheme changed its plan (Regular to Direct, say) and not its value: no move. */
  planSwitched?: boolean;
};

export type WeightedInput = {
  holdings: readonly Holding[];
  assets: AssetAllocation;
  /** The performance tables that cover `holdings`; null: no return. */
  performance: PerformanceResult | null;
  /** The blocks MF Analysis reads; left out: no ratio. */
  mfa?: Omit<MfaInput, 'holdings'> | null;
  /** The Screener pack's score in percent, by the fund's vendor key; null: no pack. */
  scores?: ReadonlyMap<string, number> | null;
  moves?: ReadonlyMap<string, FundMove> | null;
};

type Item = { h: Holding; key: string; fund: boolean; passive: boolean; asset: AssetKey; category: string; cr: number; f: Partial<Record<WeightedMetric, number>> };

const NAMES = [...new Set(CAT_ORDER.map((c) => fundCategory(c)))];
/** A category's place: MF Analysis' order, then any other fund category, then what is not a fund. */
const placeOf = (category: string, fund: boolean): number => { const i = NAMES.indexOf(category); return !fund ? NAMES.length + 1 : i < 0 ? NAMES.length : i; };
/** The category of a holding whose file gives none. */
export const NOT_GIVEN = 'Category not given';

/** One key for a scheme, whatever its plan or folio (engine/match/scheme-key.ts); a holding that is no fund by its own name. */
export { schemeKey };

/** A Direct plan, by its name as the files write it: "-Dir(G)", "Direct Plan", "- DP Growth". */
export const isDirectPlan = (name: string): boolean => /\bdir(?:ect)?\b|[-(]\s*dp\b/i.test(name);

/** The class before a category in the workbook; a holding without one, such as a PMS bought from the list, is "Not classified" (CR-0049). */
export const className = (a: AssetKey | null): string => (a === null || a === 'Unknown' ? NOT_CLASSIFIED : a);

/** A sum of values by the engine's rule: parts that cancel are zero, not what floating point leaves of them. */
const moneyOf = (items: readonly Item[]): number => moneyTotal(items.reduce((s, x) => s + x.cr, 0), items.map((x) => x.cr));

/** `none`: the portfolio, or this line of it, is worth zero or less, and nothing can be weighted by its value. */
function figuresOf(items: readonly Item[], none: boolean): WeightedFigures {
  const base = items.reduce((s, x) => s + Math.max(0, x.cr), 0);
  const one = (k: WeightedMetric): WeightedFigure | null => {
    if (none) return null;
    let w = 0;
    let sum = 0;
    for (const x of items) {
      const v = x.f[k];
      if (v === undefined || !(x.cr > 0)) continue;
      w += x.cr;
      sum += x.cr * v;
    }
    return w > 0 ? { v: sum / w, covered: w / base } : null;
  };
  return Object.fromEntries(WEIGHTED_METRICS.map((k) => [k, one(k)])) as WeightedFigures;
}

export function weightedAnalytics(inp: WeightedInput): WeightedAnalytics {
  const byId = new Map(inp.holdings.map((h) => [h.id as string, h] as const));
  const quants = inp.performance ? portfolioQuants(inp.holdings, inp.performance, { scope: 'family' as never, risk: null, perfCoversMore: true }) : null;
  const read = new Map((quants?.funds ?? []).flatMap((f) => f.holdingIds.map((id) => [id as string, f] as const)));
  const mfa = inp.mfa ? mfAnalysis({ holdings: inp.holdings, ...inp.mfa }) : null;
  const dates = new Set<DayNumber>();
  let ratios = false;
  let directRatios = false;
  let directUnscored = false;

  const items: Item[] = [];
  for (const block of inp.assets.assets) {
    for (const id of block.line.holdingIds) {
      const h = byId.get(id);
      if (!h || h.cmv.kind !== 'value') continue;
      const fund = inMfBook(h);
      const f: Item['f'] = {};
      let category = plainText(h.product ?? '') || NOT_GIVEN;
      let passive = false;
      if (fund) {
        const q = read.get(id);
        const own = mfa ? mfaFundOf(mfa, h.instrumentName) : null;
        const label = own?.fund.dispCat ?? h.categoryLabel ?? '';
        category = fundCategory(label) || NOT_GIVEN; // one name whatever the file's or the list's spelling (D477)
        passive = own?.fund.passive === true || isIndexHolding(h);
        for (const [k, t] of [['r1y', '1Y'], ['r3y', '3Y'], ['r5y', '5Y']] as const) {
          const v = q?.r[t];
          if (v?.kind !== 'value') continue;
          f[k] = v.v;
          if (q!.asOn.kind === 'value' && h.cmv.v > 0) dates.add(q!.asOn.v);
        }
        if (own) {
          for (const k of RATIOS) if (isN(own.fund.rd[k])) f[k] = Number(own.fund.rd[k]);
          if (isN(own.fund.rd.r3y)) f.roll3y = Number(own.fund.rd.r3y) * 100; // the table holds it as a fraction
          if (f.sharpe !== undefined || f.alpha !== undefined) { ratios = true; if (q?.plan === 'direct' || q?.plan === 'direct-no-record') directRatios = true; }
        }
        const s = h.instrument?.vendorKey ? inp.scores?.get(h.instrument.vendorKey) : undefined;
        if (s !== undefined) f.score = s;
        else if (inp.scores && isDirectPlan(h.instrumentName)) directUnscored = true;
      }
      items.push({ h, key: schemeKey(h), fund, passive, asset: block.asset, category, cr: h.cmv.v, f });
    }
  }

  const whole = moneyOf(items);
  const pct = (cr: number): number => (whole > 0 ? (cr / whole) * 100 : 0);
  const row = (level: AnalyticsRow['level'], key: string, asset: AssetKey | null, label: string, own: readonly Item[]): AnalyticsRow => {
    const cr = moneyOf(own);
    return { level, key, asset, label, funds: fundBookKnownOf(own.map((x) => x.h)).funds ? new Set(own.filter((x) => x.fund).map((x) => x.key)).size : null, cr, pct: pct(cr), m: figuresOf(own, whole <= 0 || cr <= 0) };
  };
  const rows: AnalyticsRow[] = [];
  const funds: AnalyticsFund[] = [];
  for (const block of inp.assets.assets) {
    const own = items.filter((x) => x.asset === block.asset);
    if (own.length === 0) continue;
    rows.push(row('asset', `a|${block.asset}`, block.asset, block.asset === 'Unknown' ? NOT_CLASSIFIED : plainText(block.line.label), own));
    const cats = new Map<string, Item[]>();
    for (const x of own) { const k = `${x.fund ? 'f' : 'p'}|${x.category}`; cats.set(k, [...(cats.get(k) ?? []), x]); }
    const ordered = [...cats].sort(([, a], [, b]) => placeOf(a[0]!.category, a[0]!.fund) - placeOf(b[0]!.category, b[0]!.fund) || b.reduce((s, x) => s + x.cr, 0) - a.reduce((s, x) => s + x.cr, 0));
    for (const [k, list] of ordered) {
      if (block.asset === 'Equity') rows.push(row('category', `c|${k}`, block.asset, list[0]!.category, list));
      const byFund = new Map<string, Item[]>();
      for (const x of list) byFund.set(x.key, [...(byFund.get(x.key) ?? []), x]);
      funds.push(...[...byFund].map(([key, own2]): AnalyticsFund => {
        const cr = moneyOf(own2);
        const name = plainText(own2[0]!.h.instrumentName);
        return { key, name: own2[0]!.fund ? schemeName(name) : name, fund: own2[0]!.fund, passive: own2.some((x) => x.passive), asset: block.asset, category: list[0]!.category, cr, pct: pct(cr), m: figuresOf(own2, whole <= 0 || cr <= 0), move: inp.moves?.get(key) ?? null };
      }).sort((a, b) => b.cr - a.cr || (a.name < b.name ? -1 : 1)));
    }
  }
  return {
    rows, total: row('total', 'total', null, 'Total portfolio', items), funds, hasScore: items.some((x) => x.f.score !== undefined),
    returnDates: [...dates].sort((a, b) => a - b), riskDate: ratios ? inp.mfa!.riskDate : '', directRatios, ...(directUnscored ? { directUnscored } : {}),
  };
}

/** What the plan does with each scheme: its value before and after, every folio and client together. */
export function planMoves(before: readonly Holding[], outcome: AfterPlan['outcome']): Map<string, FundMove> {
  const sums = new Map<string, { b: number; a: number }>();
  const holding = new Map([...before, ...outcome.after].map((h) => [h.id as string, h] as const));
  const changed = new Map(outcome.changes.map((c) => [c.holdingId as string, c] as const));
  for (const [id, h] of holding) {
    if (h.inclusion.status !== 'included') continue;
    const c = changed.get(id);
    const now = h.cmv.kind === 'value' ? h.cmv.v * 1e9 : 0;
    const s = sums.get(schemeKey(h)) ?? { b: 0, a: 0 };
    s.b += c ? c.before : now;
    s.a += c ? c.after : now;
    sums.set(schemeKey(h), s);
  }
  const out = new Map<string, FundMove>();
  for (const [k, { b, a }] of sums) {
    if (Math.abs(a - b) < 1) continue; // under one paisa
    out.set(k, b <= 0 ? 'new' : a <= 0 ? 'exit' : a < b ? 'reduced' : 'topup');
  }
  return out;
}

/** Whether a scheme changed its plan only: its holdings change and its value does not. */
export function planSwitched(before: readonly Holding[], outcome: AfterPlan['outcome'], moves: ReadonlyMap<string, FundMove>): boolean {
  const held = new Map([...before, ...outcome.after].map((h) => [h.id as string, h] as const));
  return outcome.changes.some((c) => { const h = held.get(c.holdingId); return h !== undefined && Math.abs(c.after - c.before) >= 1 && !moves.has(schemeKey(h)); });
}

/** The inputs of the deck and the workbook these figures are made from. */
export type AnalyticsSources = {
  review: Pick<Review, 'holdings' | 'assets'>;
  performance: PerformanceResult | null;
  lookthrough: ReviewLookthrough | null;
  indexProxies: readonly IndexProxy[] | null;
  mfa?: Omit<MfaInput, 'holdings'>;
  fundScores?: ReadonlyMap<string, number> | null;
};
export const BROAD_INDEX = 'Nifty 500';
/** One side of the plan: the weighted analytics, the overlap of its equity with the broad index (percent), and its companies. */
export type AnalyticsSide = { a: WeightedAnalytics; indexOverlap: number | null; companies: number | null };

function sideOf(a: WeightedAnalytics, equity: EquityLookthrough | null, proxies: AnalyticsSources['indexProxies']): AnalyticsSide {
  const proxy = proxies?.find((p) => p.index === BROAD_INDEX) ?? null;
  const o = equity && proxy ? indexOverlap(equity, proxy).overlap : null;
  const n = equity?.positions.unique;
  return { a, indexOverlap: o?.kind === 'value' ? o.v : null, companies: n?.kind === 'value' ? n.v : null };
}

const memo = new WeakMap<object, { key: unknown[]; out: { before: AnalyticsSide; after: AnalyticsSide | null } }>();
/** The family's portfolio now and, with a plan applied, after it (null without one). */
export function weightedBeforeAfter(inp: AnalyticsSources, after: AfterPlan | null): { before: AnalyticsSide; after: AnalyticsSide | null } {
  const key = [after, inp.performance, inp.lookthrough, inp.indexProxies, inp.fundScores ?? null, JSON.stringify([inp.mfa?.riskDate ?? null, inp.mfa?.risk ? 1 : 0])];
  const hit = memo.get(inp.review.holdings);
  if (hit && hit.key.every((k, i) => k === key[i])) return hit.out;
  const moves = after ? planMoves(inp.review.holdings, after.outcome) : null;
  const common = { mfa: inp.mfa ?? null, scores: inp.fundScores ?? null, moves };
  const family = inp.lookthrough?.scopes.find((s) => s.basis.key === 'family') ?? null;
  const out = {
    before: sideOf(weightedAnalytics({ holdings: inp.review.holdings, assets: inp.review.assets, performance: inp.performance, ...common }), family?.equity ?? null, inp.indexProxies),
    after: after ? sideOf(weightedAnalytics({ holdings: after.outcome.after, assets: after.assets, performance: after.performance, ...common }), after.postScope?.equity ?? null, inp.indexProxies) : null,
  };
  // a scheme the plan moves to its other plan keeps the name the portfolio gives it, not the fund list's spelling
  const nameOf = new Map(out.before.a.funds.map((f) => [f.key, f.name]));
  for (const f of out.after?.a.funds ?? []) f.name = nameOf.get(f.key) ?? f.name;
  if (out.after && moves && planSwitched(inp.review.holdings, after!.outcome, moves)) out.after.a.planSwitched = true;
  memo.set(inp.review.holdings, { key, out });
  return out;
}
