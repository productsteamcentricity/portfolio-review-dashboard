// W-177: what section 6 shows AFTER the analyst's plan, ported from the live page (11_app_ui.js rbHoldSheetRows,
// rbHoldSheetHTML, rbPostAnalyticsHTML, rbCmpTable, rbMissNote, renderProposedPerf, rbDraft). The owner's rulings 29 to 32:
// a manual worksheet as live, facts only, no tax or exit-load figure. Every figure comes from the engines already merged,
// run on the engine's after-list (engine/scenario.ts applyScenario): totals and allocation (aggregate), the look-through,
// the fund houses and the overlap (lookthrough, overlap), the performance tables (returns/performance). Nothing here makes
// a second calculation of them; this file lays the before and the after side by side and words them.
//
// Departures from the live page, each the Moderator's decision under the owner's delegation of 10 Dec 2026 (D68 to D75) or
// listed for the owner in the W-177 report: the after-list is the engine's (a New Addition names its client, M3; money is
// attributed to the clients whose redemptions funded it, M6); the invested value after a redemption is not computed (D71);
// the totals after the plan exclude the amount kept as cash, with that amount (D70); "Change in % allocation" and "Market
// Value after the plan" (D69 W5, W6); the drafted rationale has no "Reallocation suggested" / "Top-up recommended" clause
// (D69 W7) and no MF Analysis clause (the new app has no MF Analysis tab yet).

import type { Holding } from '../model/holding.ts';
import type { HoldingId } from '../model/ids.ts';
import type { AssetAllocation, DisplayUnit, Review } from '../model/review.ts';
import { ASSET_LABEL } from '../model/review.ts';
import type { Paise, ScenarioAction, ScenarioOutcome, ScenarioPlan } from '../model/scenario.ts';
import type { HoldingLookthrough, LookthroughSeries, ScopeLookthrough } from '../model/lookthrough.ts';
import type { PerformanceResult, Tenor } from '../engine/returns/performance.ts';
import { onShares, type DebtVM, type EquityVM, type LtRow, type LtTable } from './lookthrough-vm.ts';
import type { OverlapVM } from './overlap-vm.ts';
import { filedNote, type PerformanceVM } from './performance.ts';
import type { WorksheetVM } from './worksheet-vm.ts';
import { croreOfPaise, NOT_CLASSIFIED, paiseOfCrore } from '../engine/scenario.ts';
import { MISSING_MARKER } from '../config/formats.ts';
import { formatDay } from '../engine/dates.ts';
import { isN, mfaFundOf, type MfaResult } from '../engine/mf-analysis.ts';
import { excelFixed, plainText, unitName } from './format.ts';
import { balanceLine, moneySaid, moneyText, notAllocatedLine, WS } from './worksheet-vm.ts';
import { REST_COMPANIES, REST_COMPANIES_ARBITRAGE } from '../engine/lookthrough/equity.ts'; // CR-0076
import { isArbitrageCashRow } from './insights.ts';

export type AppliedOutcome = Extract<ScenarioOutcome, { kind: 'applied' }>;
export type RbReview = Pick<Review, 'holdings' | 'clients' | 'displayUnit' | 'assets'>;

/** What the store computes once per plan, review and data in use: the inputs of every view below (null parts: not computed). */
export type AfterPlan = {
  plan: ScenarioPlan;
  outcome: AppliedOutcome;
  /** Asset and product allocation of the after-list (engine computeAssetAllocation on computeTotals). */
  assets: AssetAllocation;
  /** The family look-through of the after-list (the wiring's look-through on it); null with `ltError` or no data. */
  postScope: ScopeLookthrough | null;
  /** Each included holding's look-through of the after-list (which has a record); null when not computed. */
  postHoldings: HoldingLookthrough[] | null;
  ltError: string | null;
  /** The family look-through of the review now (the store's), for the before side of the comparisons. */
  curScope: ScopeLookthrough | null;
  /** The proposed funds: the holdings of the after-list that receive a redeemed row's money, and their amounts. */
  proposed: ProposedFund[];
  /** The performance tables of the proposed funds' holdings (the store's performance line on them); null: not computed. */
  proposedPerformance: PerformanceResult | null;
  /** CR-0052: the performance tables of the whole after-list, by the store's performance line; null: not computed. */
  performance: PerformanceResult | null;
  /** The worksheet's own rows (views/worksheet-vm.ts), for the proposal slide and the workbook sheet. */
  worksheet: Extract<WorksheetVM, { kind: 'review' }>;
};

/** The row fills by action, as design tokens (config/tokens.json; deck-design-system.md section 2): the live page's light tints
 * (RB_ROWFILL) where a token has the same colour; Top-Up takes the token `topup` (tan) where the live page has pink. */
export const RB_ROW_TOKEN: Readonly<Record<Exclude<ScenarioAction, 'Retain'>, 'exit' | 'new' | 'topup' | 'honey'>> = {
  Exit: 'exit', 'New Addition': 'new', 'Top-Up': 'topup', 'Partial Rebalance': 'honey',
};

/** The words of this file: the live page's, with D69's corrections. */
export const RB = {
  sheetTitle: 'Rebalancing Holding Sheet',
  sheetSub: 'Current holdings with the rebalancing plan applied. Proposed Amount is signed: negative where money leaves an instrument, positive where it arrives.',
  sheetHeads: ['Client Name', 'Instrument Name', 'Invested Value', 'Current Market Value (as per Base File)', '% Allocation', 'Proposed Amount', 'Market Value after the plan', '% Allocation after the plan', 'Change in % allocation'],
  legendTail: 'unshaded rows are retained unchanged.',
  postTitle: 'Post-Rebalancing Analytics',
  postSub: 'The portfolio as it would stand after the rebalancing plan.',
  impactTitle: 'Rebalancing Impact',
  impactSub: 'Current portfolio vs the portfolio after the rebalancing plan. Each column normalises to 100.00% on its own basis.',
  impactHeads: ['Current %', 'Post-Rebal %', 'Change'],
  /** CR-0076: whose cash the equity's line is; only where arbitrage funds are held before or after the plan. */
  impactCash: 'Cash & Equivalents: the shares and cash of arbitrage funds, counted as cash.',
  overlapTitle: 'Post-Rebalancing Overlap Matrix',
  overlapSub: 'Built on the rebalanced holdings; weights are whole-portfolio scheme weights, on the same basis as the pre-rebalancing matrix.',
  allocTitle: 'Allocation before and after the plan',
  proposedTitle: 'Performance of the Proposed Funds',
  proposedSub: 'Funds are taken from the Proposed Funds of the plan above.',
  proposedNone: 'No proposed funds yet. Add funds to an Exit or Partial Rebalance row and they will appear here.',
  proposedNoData: 'These funds carry no performance record in the data in use. Nothing is inferred for them.',
  /** CR-0079: the proposed funds that have returns, but no table. */
  noTable: 'In no table of this review',
  proposedNoTable: 'These funds have returns on file, but none of the tables carries their kind.',
} as const;

/** D70: the sentence every "after" total and allocation carries while money is kept as cash. Default wording awaiting the owner. */
export const cashNote = (paise: Paise, unit: DisplayUnit): string =>
  `The figures after the plan exclude the ${moneySaid(paise, unit)} kept as cash.`;
/** The live rbMissNote, with the unit's name. */
export const missNote = (n: number, paise: Paise, unit: DisplayUnit): string =>
  `${n} proposed fund${n === 1 ? '' : 's'} (${moneyText(paise, unit)} ${unitName(unit)}) ${n === 1 ? 'has' : 'have'} no look-through data and ${n === 1 ? 'is' : 'are'} excluded from these mixes.`;

/** Two decimals with the sign (excelFixed gives the magnitude): "-1.25", and "+1.25" with `plus`; never "-0.00". */
const fixed2 = (v: number, plus = false): string => {
  const t = excelFixed(v, 2);
  if (/^[0.]*$/.test(t)) return t;
  return v < 0 ? `-${t}` : plus ? `+${t}` : t;
};
const pct2 = (v: number): string => `${fixed2(v)}%`;
const signed2 = (v: number): string => fixed2(v, true);
const paiseOf = (h: Holding): Paise | null => (h.cmv.kind === 'value' ? paiseOfCrore(h.cmv.v) : null);

// ---------------------------------------------------------------------------------------------------------------
// The holdings each row of the plan touches

/** The action a holding of the after-list carries on the sheet (live rbDeltaMap): the row that names it; else the money of a
 * proposed fund or New Addition arriving in it: Top-Up when it was held before, New Addition when not. */
function actionsOf(plan: ScenarioPlan, outcome: AppliedOutcome): Map<HoldingId, ScenarioAction> {
  const rows = new Map(plan.rows.map((r) => [r.id as string, r] as const));
  const out = new Map<HoldingId, ScenarioAction>();
  for (const c of outcome.changes) {
    const own = c.rowIds.map((id) => rows.get(id)).find((r) => r && r.action !== 'New Addition' && r.holdingIds.includes(c.holdingId));
    if (own) out.set(c.holdingId, own.action);
    else if (c.rowIds.some((id) => rows.get(id)?.action === 'New Addition') && c.before === 0) out.set(c.holdingId, 'New Addition');
    else out.set(c.holdingId, c.before > 0 ? 'Top-Up' : 'New Addition');
  }
  return out;
}

export type ProposedFund = { name: string; holdingIds: HoldingId[]; paise: Paise; existing: boolean; from: string[] };

/** The proposed funds (live renderProposedPerf: the Proposed Funds of the redeemed rows, by name once): each holding of the
 * after-list that receives a redeemed row's money and is not one of that row's own holdings, with the money it receives. */
export function proposedFundsOf(plan: ScenarioPlan, outcome: AppliedOutcome, review: Pick<Review, 'holdings'>): ProposedFund[] {
  const rows = new Map(plan.rows.map((r) => [r.id as string, r] as const));
  const before = new Map(review.holdings.map((h) => [h.id as string, h] as const));
  const after = new Map(outcome.after.map((h) => [h.id as string, h] as const));
  const byName = new Map<string, ProposedFund>();
  for (const c of outcome.changes) {
    const redeemed = c.rowIds.map((id) => rows.get(id)).filter((r) => r && (r.action === 'Exit' || r.action === 'Partial Rebalance') && !r.holdingIds.includes(c.holdingId));
    const h = after.get(c.holdingId);
    if (redeemed.length === 0 || !h || c.after <= c.before) continue;
    const name = plainText(h.instrumentName);
    const key = name.toLowerCase();
    const f = byName.get(key) ?? { name, holdingIds: [], paise: 0, existing: false, from: [] };
    f.holdingIds.push(c.holdingId);
    f.paise += c.after - c.before;
    f.existing = f.existing || before.has(c.holdingId);
    for (const r of redeemed) {
      if (!r || r.action === 'New Addition') continue;
      const src = before.get(r.holdingIds[0] as string);
      const s = src ? plainText(src.instrumentName) : '';
      if (s && !f.from.includes(s)) f.from.push(s);
    }
    byName.set(key, f);
  }
  return [...byName.values()];
}

// ---------------------------------------------------------------------------------------------------------------
// The Rebalancing Holding Sheet (live rbHoldSheetRows)

export type SheetLevel = 'asset' | 'product' | 'item' | 'grand';
export type SheetRowVM = {
  level: SheetLevel; client: string; label: string;
  inv: string; cmv: string; alloc: string; prop: string; reb: string; rebAlloc: string; dev: string;
  propNegative: boolean; devNegative: boolean;
  action: ScenarioAction | null;
};
export type HoldSheetVM = { unit: DisplayUnit; heads: readonly string[]; rows: SheetRowVM[]; note: string; warn: boolean; notes: string[] };

type Sums = { inv: Paise; invMissing: number; cmv: Paise; after: Paise };

export function holdSheetVM(review: RbReview, plan: ScenarioPlan, outcome: AppliedOutcome): HoldSheetVM {
  const unit = review.displayUnit;
  const clientName = (h: Holding): string => {
    const c = review.clients.find((x) => x.id === h.clientId);
    return plainText(c?.displayLabel ?? c?.label ?? h.clientLabel ?? '') || MISSING_MARKER;
  };
  const afterOf = new Map(outcome.changes.map((c) => [c.holdingId as string, c.after] as const));
  const actions = actionsOf(plan, outcome);
  const included = review.holdings.filter((h) => h.inclusion.status === 'included');
  const known = new Set(review.holdings.map((h) => h.id as string)); // OD-8: a holding with no market value is never shown, not even at 0.00
  const added = outcome.after.filter((h) => !known.has(h.id));
  type Item = { h: Holding; before: Paise; after: Paise; inv: Paise | null };
  const tree = new Map<string, Map<string, Map<string, Item[]>>>();
  const put = (h: Holding, before: Paise, after: Paise, inv: Paise | null): void => {
    const c = clientName(h);
    const a = ASSET_LABEL[h.assetClass ?? 'Unknown']; // as the allocation above it (CR-0068)
    const p = plainText(h.product ?? '') || NOT_CLASSIFIED;
    const C = tree.get(c) ?? new Map<string, Map<string, Item[]>>();
    tree.set(c, C);
    const A = C.get(a) ?? new Map<string, Item[]>();
    C.set(a, A);
    const P = A.get(p) ?? [];
    A.set(p, P);
    P.push({ h, before, after, inv });
  };
  for (const h of included) {
    const b = paiseOf(h) ?? 0;
    put(h, b, afterOf.get(h.id) ?? b, h.invested.kind === 'value' ? paiseOfCrore(h.invested.v) : null);
  }
  // an added holding: no current value or invested value (live: 0 and 0)
  for (const h of added) put(h, 0, afterOf.get(h.id) ?? paiseOf(h) ?? 0, 0);

  const total = outcome.totals.portfolio;
  const totalAfter = outcome.totals.portfolioAfter;
  const pctOf = (p: Paise, of: Paise): number | null => (of === 0 ? null : (p / of) * 100);
  const rows: SheetRowVM[] = [];
  const push = (level: SheetLevel, client: string, label: string, s: Sums, action: ScenarioAction | null): void => {
    const a1 = pctOf(s.cmv, total);
    const a2 = pctOf(s.after, totalAfter);
    const dev = a1 === null || a2 === null ? null : a2 - a1;
    const prop = s.after - s.cmv;
    rows.push({
      level, client, label,
      // KI-007 (live): an item without an invested value is a dash; a group totals the holdings that have one
      inv: level === 'item' && s.invMissing > 0 ? MISSING_MARKER : moneyText(s.inv, unit),
      cmv: moneyText(s.cmv, unit), alloc: a1 === null ? MISSING_MARKER : pct2(a1),
      prop: moneyText(prop, unit), reb: moneyText(s.after, unit), rebAlloc: a2 === null ? MISSING_MARKER : pct2(a2),
      dev: dev === null ? MISSING_MARKER : pct2(dev), propNegative: prop < 0, devNegative: dev !== null && dev < -0.005, action,
    });
  };
  const add = (x: Sums, y: Sums): Sums => ({ inv: x.inv + y.inv, invMissing: x.invMissing + y.invMissing, cmv: x.cmv + y.cmv, after: x.after + y.after });
  const zero: Sums = { inv: 0, invMissing: 0, cmv: 0, after: 0 };
  let grand = zero;
  let invMissing = 0;
  for (const [client, C] of tree) {
    for (const [asset, A] of C) {
      const products: Array<[string, Sums, Array<[Item, Sums]>]> = [];
      let aSum = zero;
      for (const [product, items] of A) {
        let pSum = zero;
        const its: Array<[Item, Sums]> = items.map((it) => {
          const s: Sums = { inv: it.inv ?? 0, invMissing: it.inv === null ? 1 : 0, cmv: it.before, after: it.after };
          pSum = add(pSum, s);
          return [it, s];
        });
        aSum = add(aSum, pSum);
        products.push([product, pSum, its]);
      }
      grand = add(grand, aSum);
      push('asset', client, asset, aSum, null);
      for (const [product, pSum, its] of products) {
        push('product', '', product, pSum, null);
        for (const [it, s] of its) {
          if (s.invMissing) invMissing++;
          push('item', '', plainText(it.h.instrumentName), s, actions.get(it.h.id) ?? null);
        }
      }
    }
  }
  push('grand', '', 'Grand Total', grand, null);
  const t = outcome.totals;
  const note = balanceLine(outcome, (p) => (t.keptAsCash > 0 ? cashNote(p, unit) : notAllocatedLine(p, unit)), unit) ?? WS.reconciled;
  const notes: string[] = [];
  if (invMissing > 0) notes.push(`Invested Value totals only the holdings that have one; ${invMissing} holding${invMissing > 1 ? 's' : ''} without an invested value ${invMissing > 1 ? 'show' : 'shows'} ${MISSING_MARKER}.`);
  return { unit, heads: RB.sheetHeads, rows, note, warn: t.unallocated < 0, notes };
}

// ---------------------------------------------------------------------------------------------------------------
// Before and after: asset, product and fund-house allocation (the brief's comparison; the live page draws none)

export type CompareRowVM = { key: string; level: 'asset' | 'product' | 'house' | 'total'; label: string; before: string; after: string; change: string; negative: boolean };

const pctValue = (v: { kind: string; v?: number }): number | null => (v.kind === 'value' ? (v.v as number) : null);
function compareRow(key: string, level: CompareRowVM['level'], label: string, a: number | null, b: number | null): CompareRowVM {
  const change = a === null && b === null ? null : (b ?? 0) - (a ?? 0);
  return {
    key, level, label: plainText(label), before: a === null ? MISSING_MARKER : fixed2(a), after: b === null ? MISSING_MARKER : fixed2(b),
    change: change === null ? MISSING_MARKER : signed2(change), negative: change !== null && change < -0.005,
  };
}

/** Asset and product shares before and after, in the order of the review's allocation, then what only the after-list has. */
export function allocationCompareVM(before: AssetAllocation, after: AssetAllocation): CompareRowVM[] {
  const rows: CompareRowVM[] = [];
  const keys: string[] = [];
  const lines = new Map<string, { label: string; level: 'asset' | 'product'; a: number | null; b: number | null }>();
  const take = (x: AssetAllocation, side: 'a' | 'b'): void => {
    for (const blk of x.assets) {
      const k = `a|${blk.line.key}`;
      if (!lines.has(k)) { lines.set(k, { label: blk.line.label, level: 'asset', a: null, b: null }); keys.push(k); }
      lines.get(k)![side] = pctValue(blk.line.pct);
      for (const p of blk.products) {
        const pk = `p|${blk.line.key}|${p.key}`;
        if (!lines.has(pk)) {
          lines.set(pk, { label: p.label, level: 'product', a: null, b: null });
          // a product only the after-list has goes under its asset
          let at = -1;
          keys.forEach((x2, i) => { if (x2 === k || x2.startsWith(`p|${blk.line.key}|`)) at = i; });
          keys.splice(at + 1, 0, pk);
        }
        lines.get(pk)![side] = pctValue(p.pct);
      }
    }
  };
  take(before, 'a');
  take(after, 'b');
  for (const k of keys) {
    const l = lines.get(k)!;
    // a line on one side only is 0.00% on the other (its holdings are all gone, or all new)
    rows.push(compareRow(k, l.level, l.label, l.a ?? (l.b !== null ? 0 : null), l.b ?? (l.a !== null ? 0 : null)));
  }
  rows.push(compareRow('total', 'total', 'Total', pctValue(before.total.pct), pctValue(after.total.pct)));
  return rows;
}

/** Fund-house shares of the mutual-fund book before and after (the engine's AmcConcentration of each family scope). CR-0059 (D442): `known`,
 * whether the fund houses after the plan are known (commentary/net-equity.ts fundBookKnownOf); where not, the shares after it are left empty. */
export function houseCompareVM(cur: ScopeLookthrough | null, post: ScopeLookthrough | null, known = true): CompareRowVM[] {
  const m = new Map<string, { label: string; a: number | null; b: number | null }>();
  const order: string[] = [];
  const take = (s: ScopeLookthrough | null, side: 'a' | 'b'): void => {
    if (!s) return;
    const lines = [...s.amc.houses.map((h) => ({ key: h.key, label: h.name, pct: h.pct })), ...(s.amc.notGiven ? [{ key: '~not-given', label: 'AMC not given', pct: s.amc.notGiven.pct }] : [])];
    for (const l of lines) {
      if (!m.has(l.key)) { m.set(l.key, { label: l.label, a: null, b: null }); order.push(l.key); }
      m.get(l.key)![side] = pctValue(l.pct);
    }
  };
  take(cur, 'a');
  if (known) take(post, 'b');
  order.sort((x, y) => Math.max(m.get(y)!.a ?? 0, m.get(y)!.b ?? 0) - Math.max(m.get(x)!.a ?? 0, m.get(x)!.b ?? 0));
  return order.map((k) => { const l = m.get(k)!; const r = compareRow(`h|${k}`, 'house', l.label, cur ? (l.a ?? 0) : null, post && known ? (l.b ?? 0) : null); return known ? r : { ...r, change: MISSING_MARKER, negative: false }; });
}

// ---------------------------------------------------------------------------------------------------------------
// The impact view (live rbCmpTable and the impact slides' pair())

/** `beside` (CR-0076): the cash of arbitrage funds: no size, sector or company, so it stands last and is never left out of a table that prints its largest lines. */
export type ImpactRowVM = { key: string; label: string; cur: string; post: string; change: string; negative: boolean; positive: boolean; beside?: true };
export type ImpactTableVM = { id: string; title: string; rows: ImpactRowVM[] };
/** `cash`: RB.impactCash, absent where no equity table has that line. */
export type ImpactVM = { equity: ImpactTableVM[] | null; debt: ImpactTableVM[] | null; note: string; cash?: string };

/** Live pair(): every label of either side, the share on each (0 when absent), largest of the two first. A line one side folds
 * into its "Other" row (it left that side's top list) shows its own share of the whole series, taken out of that row, never 0;
 * so each column still adds up. CR-0076: the lines with the cash of arbitrage funds stand last (ImpactRowVM); the companies' last line is one
 * line, by its name with that cash, also where only one side has it. */
export function pairRows(a: LtTable | null, b: LtTable | null, all: { a?: LookthroughSeries; b?: LookthroughSeries } = {}): ImpactRowVM[] {
  const m = new Map<string, { label: string; a: number; b: number }>();
  const order: string[] = [], cash = new Set<string>();
  const inRest = [a, b].some((t) => t?.rows.some((r) => r.label === REST_COMPANIES_ARBITRAGE));
  const take = (t: LtTable | null, side: 'a' | 'b'): void => {
    for (const r of t?.rows ?? []) {
      const v = pctValue(r.pct.value);
      if (v === null) continue;
      const k = inRest && r.label === REST_COMPANIES ? REST_COMPANIES_ARBITRAGE : r.label;
      if (isArbitrageCashRow(r) || k === REST_COMPANIES_ARBITRAGE) cash.add(k);
      if (!m.has(k)) { m.set(k, { label: k, a: 0, b: 0 }); order.push(k); }
      m.get(k)![side] = v;
    }
  };
  take(a, 'a');
  take(b, 'b');
  for (const [side, t, s] of [['a', a, all.a], ['b', b, all.b]] as const) {
    const other = t?.rows.find((r) => r.kind === 'folded');
    if (!s || !other) continue;
    const listed = new Set(t!.rows.map((r) => r.label));
    for (const l of s.lines) if (l.kind === 'component' && l.pct.kind === 'value' && !listed.has(l.label) && m.has(l.label)) { m.get(l.label)![side] = l.pct.v; m.get(other.label)![side] -= l.pct.v; }
  }
  // a stable sort: equal largest shares keep their first-seen order (live Array.prototype.sort is stable)
  order.sort((x, y) => Number(cash.has(x)) - Number(cash.has(y)) || Math.max(m.get(y)!.a, m.get(y)!.b) - Math.max(m.get(x)!.a, m.get(x)!.b));
  return order.map((k) => {
    const l = m.get(k)!;
    const dv = l.b - l.a;
    return { key: k, label: plainText(l.label), cur: fixed2(l.a), post: fixed2(l.b), change: signed2(dv), negative: dv < -0.005, positive: dv > 0.005, ...(cash.has(k) ? { beside: true as const } : {}) };
  });
}

const hasEquity = (vm: EquityVM | null): vm is EquityVM => !!vm && vm.exposure.value.kind === 'value' && vm.exposure.value.v > 0;
const hasDebt = (vm: DebtVM | null): vm is DebtVM => !!vm && vm.exposure.value.kind === 'value' && vm.exposure.value.v > 0;

export function impactVM(cur: { equity: EquityVM | null; debt: DebtVM | null }, post: { equity: EquityVM | null; debt: DebtVM | null }, note: string, whole: { cur: ScopeLookthrough | null; post: ScopeLookthrough | null } = { cur: null, post: null }): ImpactVM {
  const c = whole.cur;
  const p = whole.post;
  // CR-0076: with no shares but those of arbitrage funds before and after the plan there is no equity to compare
  const shares = [cur.equity, post.equity].some((x) => x !== null && hasEquity(onShares(x)));
  const equity = hasEquity(cur.equity) && hasEquity(post.equity) && shares ? [
    { id: 'rb-impact-mcap', title: 'Market-Cap Allocation', rows: pairRows(cur.equity.marketCap, post.equity.marketCap, { a: c?.equity.marketCap, b: p?.equity.marketCap }) },
    { id: 'rb-impact-sectors', title: 'Top Sectors', rows: pairRows(cur.equity.sectors, post.equity.sectors, { a: c?.equity.sectors, b: p?.equity.sectors }) },
    { id: 'rb-impact-stocks', title: 'Top Underlying Holdings', rows: pairRows(cur.equity.companies, post.equity.companies, { a: c?.equity.companies, b: p?.equity.companies }) },
  ] : null;
  const debt = hasDebt(cur.debt) && hasDebt(post.debt) ? [
    { id: 'rb-impact-ratings', title: 'Credit Rating', rows: pairRows(cur.debt.ratings, post.debt.ratings, { a: c?.debt.ratings, b: p?.debt.ratings }) },
    { id: 'rb-impact-dsectors', title: 'Sector', rows: pairRows(cur.debt.sectors, post.debt.sectors, { a: c?.debt.sectors, b: p?.debt.sectors }) },
    { id: 'rb-impact-issuers', title: 'Top Issuers', rows: pairRows(cur.debt.issuers, post.debt.issuers, { a: c?.debt.issuers, b: p?.debt.issuers }) },
  ] : null;
  const cash = equity?.some((t) => t.rows.some((r) => r.beside)) ? { cash: RB.impactCash } : {}; // CR-0076
  return { equity, debt, note, ...cash };
}

/** Live rbMissNote: the holdings new to the portfolio that the look-through has no record for, and their money; '' when none. */
export function missNoteOf(after: Pick<AfterPlan, 'outcome' | 'postHoldings'>, unit: DisplayUnit): string {
  if (after.postHoldings === null) return '';
  const none = new Set(after.postHoldings.filter((x) => x.provider === 'none').map((x) => x.holdingId as string));
  const rows = after.outcome.changes.filter((c) => c.before === 0 && c.after > 0 && none.has(c.holdingId));
  return rows.length === 0 ? '' : missNote(rows.length, rows.reduce((s, c) => s + c.after, 0), unit);
}

// ---------------------------------------------------------------------------------------------------------------
// The proposed funds' performance (live renderProposedPerf): the performance tables of the proposed holdings, each fund
// with the money the plan puts in it; a fund in no table is listed with its reason.

export type ProposedPerfVM = {
  vm: PerformanceVM | null;
  /** By fund name as the tables print it: the money proposed, whether the family holds it already, and (W-191) the reference
   * record the fund is matched to, as the performance tables name it. */
  amounts: ReadonlyMap<string, { text: string; existing: boolean; matchedTo: string }>;
  /** The funds in no table; onFile (CR-0079): the data has returns for it. */
  noData: Array<{ name: string; text: string; from: string; onFile?: true }>;
  empty: string | null;
};

export function proposedPerfVM(funds: readonly ProposedFund[], perf: PerformanceVM | null, result: PerformanceResult | null, unit: DisplayUnit): ProposedPerfVM {
  if (funds.length === 0) return { vm: null, amounts: new Map(), noData: [], empty: RB.proposedNone };
  const amounts = new Map<string, { text: string; existing: boolean; matchedTo: string }>();
  const inTable = new Set<string>();
  for (const b of result?.regular ?? []) for (const g of b.groups) for (const f of g.funds) for (const id of f.holdingIds) inTable.add(id as string);
  const noData: ProposedPerfVM['noData'] = [];
  const onFile = new Set((result?.leftOut ?? []).filter((x) => x.onFile).map((x) => x.holdingId as string));
  for (const f of funds) {
    const text = `${moneyText(f.paise, unit)} ${unitName(unit)}`;
    if (f.holdingIds.some((id) => inTable.has(id as string))) {
      for (const b of result?.regular ?? []) for (const g of b.groups) for (const r of g.funds) if (r.holdingIds.some((id) => f.holdingIds.includes(id))) amounts.set(plainText(r.name), { text, existing: f.existing, matchedTo: r.key ?? '' });
    } else noData.push({ name: f.name, text, from: f.from.join(', '), ...(f.holdingIds.some((id) => onFile.has(id as string)) ? { onFile: true as const } : {}) });
  }
  // CR-0079: a proposed fund with returns on file is named once, in the list of its own, not in the tables' note as well
  const again = result ? filedNote(result) : null;
  return { vm: perf && again !== null ? { ...perf, notes: perf.notes.filter((x) => x !== again) } : perf, amounts, noData, empty: null };
}

// ---------------------------------------------------------------------------------------------------------------
// The drafted rationale (live rbDraft and rbDraftFor), from the sources the new app has: the fund's share of the portfolio
// (clause 1), its MF Analysis ratios (clause 2), its performance row against its benchmark (clause 3) and the base file's XIRR (clause 4). Drafted when a row
// is added; the analyst edits it in place (a free-text field; D68 M12 is revised by the W-177 brief).

export const COMFORT_PCT = 10;

const tenorsOf = (cols: readonly Tenor[], r: Partial<Record<Tenor, { kind: string; v?: number }>>): Tenor[] => {
  const use = (['1Y', '3Y', '5Y'] as const).filter((c) => cols.includes(c) && r[c]?.kind === 'value');
  return use.length ? [...use] : cols.filter((c) => r[c]?.kind === 'value').slice(0, 3);
};
/** Live rbJoin: "a", "a and b", "a, b, and c". */
export function joinWords(a: readonly string[]): string {
  if (a.length <= 1) return a.join('');
  return `${a.slice(0, -1).join(', ')}${a.length > 2 ? ',' : ''} and ${a[a.length - 1]}`;
}

export function draftRationale(fundHoldings: readonly Holding[], review: Pick<Review, 'holdings' | 'clients'>, perf: PerformanceResult | null, mfa: MfaResult | null = null): string {
  if (fundHoldings.length === 0) return '';
  const cl: string[] = [];
  const total = review.holdings.filter((h) => h.inclusion.status === 'included').reduce((s, h) => s + (paiseOf(h) ?? 0), 0);
  const mine = fundHoldings.reduce((s, h) => s + (paiseOf(h) ?? 0), 0);
  if (total > 0) {
    const pct = (mine / total) * 100;
    cl.push(`holds ${fixed2(pct)}% of the total portfolio${pct > COMFORT_PCT ? `, above the ${COMFORT_PCT}% single-instrument comfort level` : ''}`);
  }
  // clause 2 (live rbDraft): the MF Analysis ratios against the category average, as section 5 shows them (its age gate applies)
  const m = mfa ? mfaFundOf(mfa, (fundHoldings[0] as Holding).instrumentName) : null;
  if (m) {
    const parts: string[] = [];
    let score = 0;
    const cmp = (k: 'sharpe' | 'sortino' | 'alpha', say: (a: string, b: string) => string): void => {
      const a = m.fund.rd[k];
      const b = m.uni[k];
      if (!isN(a) || !isN(b)) return;
      parts.push(say(fixed2(Number(a)), fixed2(Number(b))));
      score += Math.sign(Number(a) - Number(b));
    };
    cmp('sharpe', (a, b) => `Sharpe ${a} vs ${m.fund.rrCat} universe average ${b}`);
    cmp('sortino', (a, b) => `Sortino ${a} vs ${b}`);
    cmp('alpha', (a, b) => `alpha ${a}% vs ${b}%`);
    if (parts.length) cl.push(`${joinWords(parts)}, placing it ${score > 0 ? 'above' : score < 0 ? 'below' : 'broadly in line with'} category on risk-adjusted return`);
  }
  const ids = new Set(fundHoldings.map((h) => h.id as string));
  outer: for (const b of perf?.regular ?? []) {
    for (const g of b.groups) {
      const row = g.funds.find((f) => f.holdingIds.some((id) => ids.has(id as string)));
      if (!row) continue;
      const use = tenorsOf(b.cols, row.r);
      if (use.length) {
        let txt = joinWords(use.map((c) => `${c} ${fixed2((row.r[c] as { v: number }).v)}%`));
        const bench = row.bench; // CR-0036: the fund's own category's
        // CR-0018 (live rbDraft, 17 Dec patch): a row of another date says its date and is not set against the benchmark
        if (row.ownAsOn) { if (row.ownAsOn.kind === 'value') txt += ` (as on ${formatDay(row.ownAsOn.v)})`; } else if (bench) {
          const bc = use.filter((c) => bench.r[c]?.kind === 'value');
          if (bc.length) txt += ` against ${plainText(bench.name)} at ${joinWords(bc.map((c) => `${fixed2((bench.r[c] as { v: number }).v)}%`))}${bc.length > 1 ? ' respectively' : ''}`;
        }
        cl.push(txt);
      }
      break outer;
    }
  }
  const xs = fundHoldings.filter((h) => h.xirr.kind === 'value');
  const u = xs[0];
  if (u && u.xirr.kind === 'value') {
    const name = (h: Holding): string => { const c = review.clients.find((x) => x.id === h.clientId); return plainText(c?.displayLabel ?? c?.label ?? h.clientLabel ?? ''); };
    let t = `${xs.length > 1 && name(u) ? `${name(u)}'s ` : ''}client-level XIRR of ${fixed2(u.xirr.v)}%`;
    if (u.bmXirr.kind === 'value') t += ` against benchmark XIRR of ${fixed2(u.bmXirr.v)}%`;
    if (xs.length > 1) {
      let wid: Holding | null = null;
      let wg = -1;
      for (const x of xs) {
        if (x.xirr.kind === 'value' && x.bmXirr.kind === 'value') {
          const gap = Math.abs(x.xirr.v - x.bmXirr.v);
          if (gap > wg) { wg = gap; wid = x; }
        }
      }
      if (wid && wid.clientId !== u.clientId && wid.xirr.kind === 'value' && wid.bmXirr.kind === 'value') t += ` (widest gap across the family at ${name(wid)}, ${fixed2(wid.xirr.v)}% vs ${fixed2(wid.bmXirr.v)}%)`;
    }
    cl.push(t);
  }
  if (cl.length === 0) return '';
  const out = cl.join('; ');
  return `${out.charAt(0).toUpperCase()}${out.slice(1)}.`;
}

/** Crore of a paise amount, for the engines' Value<number> figures. */
export const crOf = croreOfPaise;
export type { LtRow };
