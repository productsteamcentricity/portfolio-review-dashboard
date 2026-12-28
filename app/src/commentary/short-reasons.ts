// CR-0052: the short reason of each row of the adviser's plan, for the column "Actionables" of Portfolio Actions (C-27): the adviser's own
// words where he typed a short reason, else three to five words by rule from the weighted analytics before and after the plan. The first rule
// that holds gives the words; each says only what those figures show. The full rationale is not touched: the workbook prints it.

import type { HoldingId } from '../model/ids.ts';
import type { Holding } from '../model/holding.ts';
import type { ScenarioPlan, ScenarioRow } from '../model/scenario.ts';
import type { AppliedOutcome } from '../views/rebalancing-after.ts';
import { isDirectPlan, schemeKey, type AnalyticsFund, type AnalyticsSide } from '../views/weighted-analytics.ts';
import { formatIndian } from '../views/format.ts';
import { ALPHA_LEAST } from './rebalancing-analytics.ts';

/** The most a typed reason may hold to stand in the column as it is. */
export const SHORT_REASON_MAX = 48;
/** A holding under this share of the portfolio is a small one. */
export const SMALL_HOLDING_PCT = 1;
/** The bought fund has the stronger record when its three-year Sharpe ratio is higher by at least this. Proposed, the owner's to set. */
export const STRONGER_SHARPE = 0.1;
const typed = (r: ScenarioRow): string | null => {
  const t = r.rationale.trim().replace(/\.$/, () => '');
  return t !== '' && t.length <= SHORT_REASON_MAX && !t.includes('\n') ? t : null;
};
const lower = (t: string): string => (/^[A-Z][a-z]+(?: (?:&|[A-Z][a-z]+))*$/.test(t) ? t.toLowerCase() : t);

export function shortReason(row: ScenarioRow, now: AnalyticsSide, then: AnalyticsSide, sold: AnalyticsFund | null, bought: readonly AnalyticsFund[], /** The bought holdings are Direct plans and the sold one is not. */ direct = false): string {
  const own = typed(row);
  if (own !== null) return own;
  if (row.action === 'Retain') return 'Retain';
  if (row.action === 'Top-Up') return 'Add to existing fund';
  if (row.action === 'New Addition') return 'Add a new fund';
  const plain = row.action === 'Exit' ? 'Exit the holding' : 'Reduce the holding';
  if (sold === null) return plain;
  if (bought.length === 0) return row.action === 'Exit' ? 'Exit and raise cash' : 'Reduce and raise cash';
  // the same scheme again: another plan of it, no change of fund
  if (bought.every((f) => f.key === sold.key)) return direct ? 'Switch to the Direct plan' : 'Switch of plan, same fund';
  if (bought.every((f) => f.asset !== sold.asset)) {
    const to = new Set(bought.map((f) => f.asset));
    return to.size === 1 && bought[0]!.asset !== 'Unknown' ? `Move to ${lower(bought[0]!.asset)}` : 'Change the asset allocation';
  }
  const same = bought.every((f) => f.fund && f.asset === sold.asset && f.category === sold.category);
  // the stronger record is the higher Sharpe ratio and no lower alpha, as the fund table and the ratios print them
  const stronger = (f: AnalyticsFund): boolean => f.m.sharpe !== null && sold.m.sharpe !== null && f.m.alpha !== null && sold.m.alpha !== null
    && Number(formatIndian(f.m.sharpe.v)) - Number(formatIndian(sold.m.sharpe.v)) >= STRONGER_SHARPE - 1e-9 && Number(formatIndian(f.m.alpha.v)) >= Number(formatIndian(sold.m.alpha.v));
  if (same && bought.every(stronger)) return `Stronger ${lower(sold.category)} fund`;
  const row0 = (x: AnalyticsSide): number => x.a.rows.find((r) => r.level === 'category' && r.asset === sold.asset && r.label === sold.category)?.funds ?? 0;
  if (sold.pct < SMALL_HOLDING_PCT) return 'Consolidate small holding';
  if (sold.fund && row0(now) > 1 && row0(then) < row0(now)) return `Fewer ${lower(sold.category)} funds`;
  if (sold.fund && !sold.passive && sold.m.alpha !== null && Number(formatIndian(sold.m.alpha.v)) <= -ALPHA_LEAST) return 'Weak risk-adjusted record';
  const cats = new Set(bought.map((f) => f.category));
  if (sold.asset === 'Equity' && cats.size === 1 && bought[0]!.fund && bought[0]!.category !== sold.category) return `Move to ${lower(bought[0]!.category)}`;
  return plain;
}

/** The short reason of every row of a plan, by its id. */
export function shortReasons(plan: ScenarioPlan, holdings: readonly Holding[], outcome: AppliedOutcome, now: AnalyticsSide, then: AnalyticsSide): Map<string, string> {
  const held = new Map([...holdings, ...outcome.after].map((h) => [h.id as string, h] as const));
  const fundOf = (x: AnalyticsSide, id: HoldingId): AnalyticsFund | null => { const h = held.get(id); return h ? x.a.funds.find((f) => f.key === schemeKey(h)) ?? null : null; };
  return new Map(plan.rows.map((r) => {
    const own = new Set<string>('holdingIds' in r ? r.holdingIds : []);
    const into = outcome.changes.filter((c) => c.after > c.before && c.rowIds.includes(r.id) && !own.has(c.holdingId));
    const bought = into.flatMap((c) => fundOf(then, c.holdingId) ?? []);
    const isDirect = (id: string): boolean => isDirectPlan(held.get(id)?.instrumentName ?? '');
    const first = [...own][0];
    return [r.id as string, shortReason(r, now, then, first === undefined ? null : fundOf(now, first as HoldingId), bought, first !== undefined && !isDirect(first) && into.length > 0 && into.every((c) => isDirect(c.holdingId)))] as const;
  }));
}
