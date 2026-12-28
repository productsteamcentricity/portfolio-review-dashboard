// CR-0052: what the slides C-54, C-54:pre, C-54:post, C-55, the short reasons of C-27 and the workbook's sheet "Rebalancing analytics" are
// made of: one call of the weighted analytics before and after the plan (views/weighted-analytics.ts), and the paragraphs of the slides.

import type { DisplayUnit } from '../model/review.ts';
import type { ScopeLookthrough } from '../model/lookthrough.ts';
import type { AfterPlan } from './rebalancing-after.ts';
import { comparedFunds } from '../engine/overlap.ts';
import { compositionRows, whyParagraphs, type CompositionRow, type Paragraph } from '../commentary/rebalancing-analytics.ts';
import { shortReasons } from '../commentary/short-reasons.ts';
import { noShareReason } from './no-share.ts';
import { weightedBeforeAfter, type AnalyticsSide, type AnalyticsSources } from './weighted-analytics.ts';

export type RebalancingAnalytics = { before: AnalyticsSide; after: AnalyticsSide; composition: CompositionRow[]; why: Paragraph[]; reasons: ReadonlyMap<string, string> };

/** The average overlap of the pairs of equity funds compared (engine/overlap.ts comparedFunds), percent; null under two funds. */
export function averagePair(o: ScopeLookthrough['overlap'] | null): number | null {
  if (!o || o.unavailable !== null || o.funds.length < 2) return null;
  const own = new Set(comparedFunds(o));
  const vs = o.pairs.flatMap((p) => (own.has(p.a) && own.has(p.b) && p.pct.kind === 'value' ? [p.pct.v] : []));
  return vs.length === 0 ? null : vs.reduce((s, v) => s + v, 0) / vs.length;
}

/** The plan's analytics; null without a plan applied, when it moves no money, or when a side of it is worth zero or less. */
export function rebalancingAnalytics(inp: AnalyticsSources, after: AfterPlan | null, unit: DisplayUnit): RebalancingAnalytics | null {
  if (!after || after.outcome.changes.every((c) => c.before === c.after)) return null;
  if (noShareReason(inp.review.assets) || noShareReason(after.assets)) return null;
  const x = weightedBeforeAfter(inp, after);
  if (!x.after) return null;
  const now = averagePair(inp.lookthrough?.scopes.find((s) => s.basis.key === 'family')?.overlap ?? null), then = averagePair(after.postScope?.overlap ?? null);
  return {
    before: x.before, after: x.after, composition: compositionRows(x.before, x.after),
    why: whyParagraphs({ now: x.before, then: x.after, totals: after.outcome.totals, averageOverlap: now === null || then === null ? null : { now, then }, unit }),
    reasons: shortReasons(after.plan, inp.review.holdings, after.outcome, x.before, x.after),
  };
}
