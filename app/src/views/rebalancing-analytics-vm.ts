// CR-0052: what the slides C-54, C-54:pre, C-54:post, C-55, the short reasons of C-27 and the workbook's sheet "Rebalancing analytics" are
// made of: one call of the weighted analytics before and after the plan (views/weighted-analytics.ts), and the paragraphs of the slides.

import type { DisplayUnit } from '../model/review.ts';
import type { AmcConcentration, ScopeLookthrough } from '../model/lookthrough.ts';
import type { Holding } from '../model/holding.ts';
import type { AfterPlan } from './rebalancing-after.ts';
import type { ReviewLookthrough } from '../model/lookthrough.ts';
import { equityKnownOf, fundBookKnownOf } from '../commentary/net-equity.ts';
import { computeLiquidity } from '../engine/aggregate/allocation.ts';
import { computeTotals } from '../engine/aggregate/totals.ts';
import { ipsActuals, type IpsInput } from '../engine/ips.ts';
import { comparedFunds } from '../engine/overlap.ts';
import { compositionRows, whyParagraphs, type CompositionRow, type EquityLooked, type Paragraph } from '../commentary/rebalancing-analytics.ts';
import { shortReasons } from '../commentary/short-reasons.ts';
import { buildAmcVM } from './amc.ts';
import type { Figure } from './overview-vm.ts';
import { noShareReason } from './no-share.ts';
import { weightedBeforeAfter, type AnalyticsSide, type AnalyticsSources } from './weighted-analytics.ts';

/** CR-0058: the family's fund houses before and after the plan: the rows of the Fund Houses slide (views/amc.ts), shares of the mutual
 * fund book. `above`: how many are above `capPct`; null where the cap is not tested. */
export type HousesSide = { rows: Array<{ name: string; cr: number | null; pct: number | null; above: boolean | null }>; capPct: number | null; above: number | null };
export function housesSide(amc: AmcConcentration | null | undefined, holdings: readonly Holding[], unit: DisplayUnit): HousesSide | null {
  if (!amc || (amc.houses.length === 0 && amc.notGiven === null)) return null;
  const vm = buildAmcVM({ amc, holdings, unit }), v = (x: Figure): number | null => (x.value.kind === 'value' ? x.value.v : null);
  const tested = vm.cap.tested && vm.cap.pct !== null;
  return { rows: vm.rows.map((r) => ({ name: r.name, cr: v(r.cr), pct: v(r.pct), above: r.capStatus === null ? null : r.capStatus === 'above' })), capPct: tested ? vm.cap.pct : null, above: tested ? vm.rows.filter((r) => r.kind === 'house' && r.capStatus === 'above').length : null };
}
/** CR-0058 (D424, D425): the profile's share of equity, the shares inside hybrid funds counted before hedges, now and after the plan,
 * percent of the value: for the rows on the profile alone (what moves with the market is commentary/net-equity.ts). It is the
 * equity row of IPS Profile Compliance (engine/ips.ts ipsActuals effEq), on the holdings of each side. Null where a side has no
 * look-through, or a line whose equity content is not known (D436), so that the share is not known whole. */
export function equityLooked(inp: { review: Pick<AnalyticsSources['review'], 'holdings' | 'assets'>; lookthrough: ReviewLookthrough | null }, after: Pick<AfterPlan, 'outcome' | 'assets' | 'postHoldings'> | null): EquityLooked | null {
  if (!after || !inp.lookthrough || after.postHoldings === null) return null;
  const side = (holdings: readonly Holding[], assets: IpsInput['assets'], records: ReviewLookthrough['holdings']): number | null => {
    if (!equityKnownOf(holdings, records)) return null;
    const totals = computeTotals(holdings);
    const x: IpsInput = { holdings, totals, assets, liquidity: computeLiquidity(holdings, totals), family: null, lookthroughs: new Map(records.map((r) => [r.holdingId, r])), cost: null };
    const { v } = ipsActuals(x).effEq;
    return v === null ? null : v * 100;
  };
  const now = side(inp.review.holdings, inp.review.assets, inp.lookthrough.holdings), then = side(after.outcome.after, after.assets, after.postHoldings);
  return now === null || then === null ? null : { now, then };
}
export type RebalancingAnalytics = { before: AnalyticsSide; after: AnalyticsSide; /** CR-0058, the workbook's. */ houses: { before: HousesSide | null; after: HousesSide | null; /** Why there are no shares after the plan (D442); null where there are, or where no fund is held. */ why: string | null }; composition: CompositionRow[]; why: Paragraph[]; reasons: ReadonlyMap<string, string> };

/** The average overlap of the pairs of equity funds compared (engine/overlap.ts comparedFunds), percent; null under two funds. */
export function averagePair(o: ScopeLookthrough['overlap'] | null): number | null {
  if (!o || o.unavailable !== null || o.funds.length < 2) return null;
  const own = new Set(comparedFunds(o));
  const vs = o.pairs.flatMap((p) => (own.has(p.a) && own.has(p.b) && p.pct.kind === 'value' ? [p.pct.v] : []));
  return vs.length === 0 ? null : vs.reduce((s, v) => s + v, 0) / vs.length;
}

/** The one line of the workbook's table of fund houses where the plan leaves the shares not known (D442). */
export const HOUSES_NOT_KNOWN = 'No share after the plan is given: the kind or the fund house of a fund held after it is not on record.';
/** The plan's analytics; null without a plan applied, when it moves no money, or when a side of it is worth zero or less. */
export function rebalancingAnalytics(inp: AnalyticsSources, after: AfterPlan | null, unit: DisplayUnit): RebalancingAnalytics | null {
  if (!after || after.outcome.changes.every((c) => c.before === c.after)) return null;
  if (noShareReason(inp.review.assets) || noShareReason(after.assets)) return null;
  const x = weightedBeforeAfter(inp, after);
  if (!x.after) return null;
  const family = inp.lookthrough?.scopes.find((s) => s.basis.key === 'family');
  const now = averagePair(family?.overlap ?? null), then = averagePair(after.postScope?.overlap ?? null);
  const known = fundBookKnownOf(after.outcome.after).houses;
  return {
    before: x.before, after: x.after, houses: { before: housesSide(family?.amc, inp.review.holdings, unit), after: known ? housesSide(after.postScope?.amc, after.outcome.after, unit) : null, why: known ? null : HOUSES_NOT_KNOWN }, composition: compositionRows(x.before, x.after),
    why: whyParagraphs({ equityKnown: equityKnownOf(inp.review.holdings, inp.lookthrough?.holdings) && equityKnownOf(after.outcome.after, after.postHoldings), now: x.before, then: x.after, totals: after.outcome.totals, averageOverlap: now === null || then === null ? null : { now, then }, unit }),
    reasons: shortReasons(after.plan, inp.review.holdings, after.outcome, x.before, x.after),
  };
}
