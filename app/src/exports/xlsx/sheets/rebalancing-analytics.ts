// CR-0052: the sheet "Rebalancing analytics" of a With Rebalancing workbook whose plan is in the file: the category table before and after
// the plan, the change of each line, and every fund with its share, its figures and what the plan does with it. The figures are those of the
// slides C-54:pre, C-54:post and C-55 (views/rebalancing-analytics-vm.ts), as numbers rounded as those print; a figure that is not known is
// a blank cell, never zero.

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import { numCell, strCell } from '../spec.ts';
import type { DisplayUnit } from '../../../model/review.ts';
import { displayRounded, unitHeader } from '../../../views/format.ts';
import type { RebalancingAnalytics } from '../../../views/rebalancing-analytics-vm.ts';
import { BROAD_INDEX, className, WEIGHTED_METRICS, type AnalyticsSide, type FundMove, type WeightedFigures, type WeightedMetric } from '../../../views/weighted-analytics.ts';

/** Its own constant, as REBALANCING_SHEET: the current dashboard's insights bundle carries sheet-names.ts and must stay as it is. */
export const REBALANCING_ANALYTICS_SHEET = 'Rebalancing Analytics';
export type RebalancingAnalyticsInput = { x: Pick<RebalancingAnalytics, 'before' | 'after' | 'composition'>; unit: DisplayUnit; asOnText: string | null };

const HEAD: Readonly<Record<WeightedMetric, string>> = { score: 'Score %', r1y: '1Y %', r3y: '3Y return (weighted) %', r5y: '5Y %', beta: 'Beta', sd: 'SD %', alpha: 'Alpha %', sortino: 'Sortino', sharpe: 'Sharpe', dc: 'Down Cap. %', roll3y: '3Y rolling return (weighted) %' };
const PCT: StyleSpec = { fmt: 'pct', align: 'right' };
const NUM: StyleSpec = { fmt: 'money', align: 'right' };
const STYLE = (k: WeightedMetric): StyleSpec => (k === 'beta' || k === 'sortino' || k === 'sharpe' ? NUM : PCT);
const MOVE: Readonly<Record<FundMove, string>> = { exit: 'Exit', reduced: 'Reduced', topup: 'Top-up', new: 'New addition' };
const SIDES = [['before', 'Before'], ['after', 'After']] as const;

export function rebalancingAnalyticsHeads(unit: DisplayUnit): string[] {
  return ['Table', 'Portfolio', 'Category', 'Fund', 'Funds', `Value ${unitHeader(unit)}`, '% Total', ...WEIGHTED_METRICS.map((k) => HEAD[k]), 'Plan'];
}
export function rebalancingAnalyticsRows({ x, unit, asOnText }: RebalancingAnalyticsInput): CellSpec[][] {
  const n = (v: number | null, s: StyleSpec): CellSpec => (v === null ? null : numCell(displayRounded(v), s));
  const money = (cr: number): CellSpec => n(unit === 'lakh' ? cr * 100 : cr, NUM);
  const figures = (m: WeightedFigures): CellSpec[] => WEIGHTED_METRICS.map((k) => n(m[k]?.v ?? null, STYLE(k)));
  const rows: CellSpec[][] = [];
  for (const [side, name] of SIDES) for (const r of [...x[side].a.rows, x[side].a.total]) {
    rows.push([strCell('Categories'), strCell(name), strCell(r.level === 'category' ? `${className(r.asset)}: ${r.label}` : r.label), null, r.funds === 0 ? null : numCell(r.funds), money(r.cr), n(r.pct, PCT), ...figures(r.m), null]);
  }
  rows.push([]);
  // what each weighted figure rests on: the part of the line's value whose holdings have it
  for (const [side, name] of SIDES) for (const r of [...x[side].a.rows, x[side].a.total]) {
    rows.push([strCell('Coverage, % of value'), strCell(name), strCell(r.level === 'category' ? `${className(r.asset)}: ${r.label}` : r.label), null, null, null, null, ...WEIGHTED_METRICS.map((k) => n(r.m[k] ? r.m[k].covered * 100 : null, PCT)), null]);
  }
  rows.push([]);
  const show = (cr: number): number => displayRounded(unit === 'lakh' ? cr * 100 : cr);
  for (const c of x.composition) {
    const asset = c.before?.asset ?? c.after?.asset;
    rows.push([strCell('Change'), strCell('After less before'), strCell(c.level === 'category' ? `${className(asset ?? null)}: ${c.label}` : c.label), null, numCell((c.after?.funds ?? 0) - (c.before?.funds ?? 0)),
      n(show(c.after?.cr ?? 0) - show(c.before?.cr ?? 0), NUM), n(displayRounded(c.after?.pct ?? 0) - displayRounded(c.before?.pct ?? 0), PCT), ...WEIGHTED_METRICS.map(() => null), null]);
  }
  rows.push([]);
  for (const [side, name] of SIDES) for (const f of x[side].a.funds) {
    rows.push([strCell('Funds'), strCell(name), strCell(`${className(f.asset)}: ${f.category}`), strCell(f.name), null, money(f.cr), n(f.pct, PCT), ...figures(f.m), f.move ? strCell(MOVE[f.move]) : null]);
  }
  rows.push([]);
  const overlap = (s: AnalyticsSide): CellSpec => n(s.indexOverlap, PCT);
  for (const [side, name] of SIDES) if (x[side].indexOverlap !== null) rows.push([strCell('Overlap'), strCell(name), strCell(`Equity overlap with ${BROAD_INDEX}`), null, null, null, overlap(x[side])]);
  const a = x.before.a;
  for (const t of [
    `${asOnText ? `Portfolio as on ${asOnText}. ` : ''}Each figure is an average weighted by market value over the holdings that have it; a blank cell is a figure that is not available.`,
    'The rows "Coverage" give, for each figure above, the part of the line\'s value whose holdings have it. Two sides with different coverage are not like for like.',
    'Beta, alpha and down capture are measured against the index of the fund\'s category (Nifty 100, Midcap 150 or Smallcap 250; Nifty 500 for the others), so an average mixes benchmarks. 3Y rolling return: the average of the three-year returns a year over the daily windows ending in the two years to the date of the ratios.',
    'A weighted average of ratios is an approximation of the portfolio\'s own ratio. Returns and ratios are the past record of the funds, not a forecast.',
    ...(a.riskDate ? [`Risk ratios: three years to ${a.riskDate}, equity funds only.`] : []),
  ]) rows.push([strCell('Note'), strCell(t)]);
  return rows;
}

export function rebalancingAnalyticsSheet(input: RebalancingAnalyticsInput): SheetSpec {
  const heads = rebalancingAnalyticsHeads(input.unit);
  const widths = [20, 16, 34, 44, 8, 14, 10, ...WEIGHTED_METRICS.map(() => 11), 14];
  return {
    name: REBALANCING_ANALYTICS_SHEET, columns: heads.map((header, i) => ({ header, key: `c${i}`, width: widths[i]! })),
    rows: rebalancingAnalyticsRows(input).map((r) => heads.map((_h, i) => r[i] ?? null)), freeze: { rows: 1, cols: 0 }, filter: false,
  };
}
