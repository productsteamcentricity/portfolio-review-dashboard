// CR-0050, CR-0057: the value-weighted fund figures the Review Snapshot (C-07) prints, now and after the adviser's plan: an adapter over
// views/weighted-analytics.ts, so that this slide and the rebalancing slides print one figure. Nothing is averaged here. The three-year
// return of this slide is the ROLLING one (roll3y, the record of MF Analysis); the trailing r3y is another figure with another name.
// A weighted average of ratios is an approximation of the portfolio's own ratio, so every label says "weighted", and the footnote says how
// much of the value it covers.

import { RETURN_LABEL, SHARPE_LABEL, weightedAnalytics, weightedBeforeAfter, type AnalyticsSources, type WeightedAnalytics } from './weighted-analytics.ts';
import type { AfterPlan } from './rebalancing-after.ts';
import type { Holding } from '../model/holding.ts';
import { isEquityMf } from '../engine/mf-analysis.ts';

/** `v`: not rounded; `covered`: the share (above 0, to 1) of the value of all the holdings whose funds have the figure. */
export type WeightedFigure = { v: number; covered: number; /** The same of the value of the equity mutual funds alone. */ ofFunds: number };
/** roll3y: the 3Y average rolling return, percent; dc: the downside capture, percent; null: no fund has the figure. */
export type WeightedSide = { roll3y: WeightedFigure | null; sharpe: WeightedFigure | null; dc: WeightedFigure | null };
export type WeightedMeasures = { before: WeightedSide; after: WeightedSide | null };
/** A weighted figure speaks for the equity mutual funds only when it covers at least this share of their value (D392). */
export const LEAST_COVERAGE = 0.5;
export const enough = (x: WeightedFigure | null): WeightedFigure | null => (x !== null && x.ofFunds >= LEAST_COVERAGE - 1e-9 ? x : null);
export const LABELS = { roll3y: RETURN_LABEL.roll3y, sharpe: SHARPE_LABEL, dc: 'Downside capture (weighted)' } as const;

const RATIOS = ['roll3y', 'sharpe', 'dc'] as const;
/** An equity mutual fund, as MF Analysis reads one; an ETF held as such is not in its table and has no figure there. */
const isFund = (h: Holding): boolean => h.assetClass === 'Equity' && (h.product === 'Mutual Funds' || isEquityMf(h));
function sideOf(a: WeightedAnalytics, holdings: readonly Holding[]): WeightedSide {
  const equity = a.funds.filter((f) => f.fund && f.asset === 'Equity' && f.cr > 0);
  const worth = holdings.reduce((s, h) => s + (h.inclusion.status === 'included' && h.cmv.kind === 'value' && isFund(h) ? Math.max(0, h.cmv.v) : 0), 0);
  const one = (k: (typeof RATIOS)[number]): WeightedFigure | null => {
    const x = a.total.m[k];
    return x === null || worth <= 0 ? null : { ...x, ofFunds: equity.reduce((s, f) => s + f.cr * (f.m[k]?.covered ?? 0), 0) / worth };
  };
  return { roll3y: one('roll3y'), sharpe: one('sharpe'), dc: one('dc') };
}
/** The figures of some of the holdings. */
function ofSome(inp: AnalyticsSources, ids: ReadonlySet<string>): WeightedSide {
  const { assets } = inp.review;
  const cut = { ...assets, assets: assets.assets.map((b) => ({ ...b, line: { ...b.line, holdingIds: b.line.holdingIds.filter((id) => ids.has(id)) } })) };
  const holdings = inp.review.holdings.filter((h) => ids.has(h.id));
  return sideOf(weightedAnalytics({ holdings, assets: cut, performance: null, mfa: inp.mfa ?? null }), holdings);
}

/** The weighted figures of the family, or of the holdings of a scope (`ids`), and after the family's plan when there is one. */
export function weightedMeasures(inp: AnalyticsSources, ids: ReadonlySet<string> | null, after: AfterPlan | null): WeightedMeasures {
  if (ids) return { before: ofSome(inp, ids), after: null };
  const both = weightedBeforeAfter(inp, after);
  return { before: sideOf(both.before.a, inp.review.holdings), after: both.after && sideOf(both.after.a, after!.outcome.after) };
}
/** CR-0061 (D453): the three-year alpha of some of the holdings, weighted by value: the Alpha column of the weighted analytics
 * (views/weighted-analytics.ts) over these holdings alone, so that the Review Snapshot quotes the figure the rebalancing slides would.
 * `ofFunds`: the share of the value of these holdings whose funds have an alpha on file. Null: none has. */
export function alphaOf(inp: AnalyticsSources, ids: ReadonlySet<string>): { v: number; ofFunds: number } | null {
  const { assets } = inp.review, holdings = inp.review.holdings.filter((h) => ids.has(h.id));
  const cut = { ...assets, assets: assets.assets.map((b) => ({ ...b, line: { ...b.line, holdingIds: b.line.holdingIds.filter((id) => ids.has(id)) } })) };
  const x = weightedAnalytics({ holdings, assets: cut, performance: null, mfa: inp.mfa ?? null }).total.m.alpha;
  return x === null ? null : { v: x.v, ofFunds: x.covered };
}
/** The weighted three-year rolling return of some of the holdings. */
export const returnOf = (inp: AnalyticsSources, ids: ReadonlySet<string>): WeightedFigure | null => ofSome(inp, ids).roll3y;
