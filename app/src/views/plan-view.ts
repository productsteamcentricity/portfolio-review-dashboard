// W-192: two conveniences of the live plan table (section 6), screen state only: the sort by a column heading (live
// REBAL_SORT, rbApplySort, rbSortTh: first click up, second down, third the plan's own order) and the filter by an action
// box's heading (live REBAL_FILTER: "Filtered to <action>, clear"; it goes off when a row moves to another action or a fund
// is added to another box). Neither is in the plan, the audit, the slides or the workbook: they keep the plan's order and
// all its rows, and the boxes and the strip ignore the filter. Pure: rows in, rows out, never a figure computed.
//
// Blanks last, in either direction (the brief of W-192; the live page sorted a blank as the lowest value). Equal rows keep
// the plan's order (a stable sort, as the live decorate-sort-undecorate).

import type { ScenarioAction } from '../model/scenario.ts';
import { ACTIONS, COLUMNS, type RowVM } from './worksheet-vm.ts';

export type PlanSortKey = 'client' | 'name' | 'category' | 'product' | 'asset' | 'amount' | 'pct' | 'action' | 'rationale';
export type PlanSort = { key: PlanSortKey; dir: 1 | -1 } | null;
/** The section's screen state of the plan table: the sort and the filter, and the review they belong to. */
export type PlanView = { sort: PlanSort; filter: ScenarioAction | null };
export const NO_PLAN_VIEW: PlanView = Object.freeze({ sort: null, filter: null });

/** The sort key of each column heading of the plan table (the row number "Row" is not sorted). */
export const SORT_KEY_OF: Readonly<Record<typeof COLUMNS[number], PlanSortKey>> = {
  Client: 'client', 'Instrument Name': 'name', Category: 'category', 'Product Class': 'product', 'Asset Class': 'asset',
  Amount: 'amount', '% Allocation': 'pct', Actionables: 'action', Rationale: 'rationale',
};

/** A click on a heading: a new column sorts up, the same column up then down, then the plan's own order (live rbWireSort). */
export function nextSort(s: PlanSort, key: PlanSortKey): PlanSort {
  if (s === null || s.key !== key) return { key, dir: 1 };
  return s.dir === 1 ? { key, dir: -1 } : null;
}

/** aria-sort of a heading: set on the sorted column only. */
export function ariaSortOf(s: PlanSort, key: PlanSortKey): 'ascending' | 'descending' | undefined {
  if (s === null || s.key !== key) return undefined;
  return s.dir === 1 ? 'ascending' : 'descending';
}

/** The words a heading's button adds for a screen reader: what the next click does. */
export function sortHint(s: PlanSort, key: PlanSortKey): string {
  const next = nextSort(s, key);
  return next === null ? 'click for the plan\'s order' : next.dir === 1 ? 'click to sort up' : 'click to sort down';
}

/** The value a row sorts by: text in lower case, a number, or null for a blank cell (always last). */
export function sortValue(r: RowVM, key: PlanSortKey): string | number | null {
  const text = (t: string): string | null => {
    const v = t.trim().toLowerCase();
    return v === '' ? null : v;
  };
  switch (key) {
    case 'client': {
      if (r.clientSelect) return text(r.clientSelect.options.find((o) => o.value === r.clientSelect!.value)?.label ?? '');
      return text(r.clientText);
    }
    case 'name': return text(r.name);
    case 'category': return text(r.category);
    case 'product': return text(r.product);
    case 'asset': return text(r.asset);
    case 'amount': return r.sortAmount;
    case 'pct': {
      // the percent as the column prints it: Exit 100.00, Partial Rebalance and Top-Up their share; Retain and New Addition blank
      const shown = r.amount.kind === 'exit' || r.amount.kind === 'qty' ? r.amount.pct : '';
      const n = shown === '' ? NaN : Number(shown);
      return Number.isFinite(n) ? n : null;
    }
    // by the order of the action boxes, not the alphabet (live rbSortVal 'action')
    case 'action': return ACTIONS.indexOf(r.action);
    case 'rationale': return text(r.rationale);
  }
}

/** The rows in the sort's order (a new array; the plan's own order when `s` is null). Stable; blanks last either way. */
export function sortPlanRows<R extends RowVM>(rows: readonly R[], s: PlanSort): R[] {
  if (s === null || rows.length < 2) return [...rows];
  const dec = rows.map((r, i) => ({ r, i, v: sortValue(r, s.key) }));
  dec.sort((a, b) => {
    if (a.v === null || b.v === null) return a.v === null && b.v === null ? a.i - b.i : a.v === null ? 1 : -1;
    const c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v));
    return c !== 0 ? c * s.dir : a.i - b.i;
  });
  return dec.map((x) => x.r);
}

/** The rows of one action (all rows when `filter` is null), in the order given. */
export function filterPlanRows<R extends RowVM>(rows: readonly R[], filter: ScenarioAction | null): R[] {
  return filter === null ? [...rows] : rows.filter((r) => r.action === filter);
}

/** A click on a box's heading: the table shows that action; a second click on the same heading shows all rows again. */
export function toggleFilter(v: PlanView, action: ScenarioAction): PlanView {
  return { ...v, filter: v.filter === action ? null : action };
}

/** A row moved to `action`, or a fund added to its box: the filter goes off unless it is that action (live rbSetAction). */
export function afterAction(v: PlanView, action: ScenarioAction): PlanView {
  return v.filter !== null && v.filter !== action ? { ...v, filter: null } : v;
}

/** What the table draws: filtered, then sorted. */
export function planRowsShown<R extends RowVM>(rows: readonly R[], v: PlanView): R[] {
  return sortPlanRows(filterPlanRows(rows, v.filter), v.sort);
}

/** The chip's words (live "Filtered to <action> × clear", without the sign). */
export const filterChipText = (a: ScenarioAction): string => `Filtered to ${a}, clear`;
/** The table under a filter with no row of that action (live :3061). */
export const filterEmptyText = (a: ScenarioAction): string => `No instruments assigned to ${a}.`;
