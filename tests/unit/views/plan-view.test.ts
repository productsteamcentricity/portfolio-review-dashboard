// covers: U-35 BR-3.6
// The plan table's sort and its filter by an action box (views/plan-view.ts; the live page's REBAL_SORT, rbApplySort,
// rbSortTh and REBAL_FILTER), on hand-made rows: first click up, second down, third the plan's own order; aria-sort on the
// sorted heading only; text without regard to case, numbers as numbers, the action by the order of the boxes; blanks last
// in either direction; equal rows keep the plan's order; the filter shows one action's rows, a second click on the same
// heading shows all again, and it goes off when a row moves to another action or a fund is added to another box. Neither
// changes the rows given (the plan, the slides and the workbook keep the plan's order). Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { RowVM } from '../../../app/src/views/worksheet-vm.ts';
import {
  afterAction, ariaSortOf, filterChipText, filterEmptyText, filterPlanRows, nextSort, NO_PLAN_VIEW, planRowsShown, SORT_KEY_OF, sortPlanRows, sortValue,
  toggleFilter, type PlanSort,
} from '../../../app/src/views/plan-view.ts';
import { COLUMNS } from '../../../app/src/views/worksheet-vm.ts';

type Over = Partial<RowVM> & { rowId: string };
function row(o: Over): RowVM {
  return {
    key: o.rowId, n: Number(o.rowId), name: '', clientText: '', clientSelect: null, category: '', product: '', asset: '',
    action: 'Retain', amount: { kind: 'retain' }, ofText: null, pctOf: null, rationale: '', refusal: null, dests: null, unallocated: null, note: null,
    sortAmount: null, ...o,
  };
}
// by hand: four held rows and a New Addition; Retain is blank in Amount and %, the New Addition (5 % of the portfolio of a
// client not chosen yet) in Amount only
const ROWS: RowVM[] = [
  row({ rowId: '1', name: 'charlie Large Cap', clientText: 'Sample Client B', category: 'Large Cap', action: 'Exit', amount: { kind: 'exit', text: '2.00', pct: '100.00' }, sortAmount: 200, rationale: 'b' }),
  row({ rowId: '2', name: 'Alpha Flexi Cap', clientSelect: { options: [{ value: 'combined', label: 'All clients (combined)' }, { value: 'cl_b', label: 'Sample Client B' }], value: 'cl_b' }, action: 'Partial Rebalance', amount: { kind: 'qty', basis: 'pct', amount: '0.50', pct: '50.00' }, sortAmount: 50 }),
  row({ rowId: '3', name: 'Bravo Bond', clientText: 'Sample Client A', category: 'Corporate Bond', action: 'Top-Up', amount: { kind: 'qty', basis: 'amount', amount: '1.00', pct: '33.33' }, sortAmount: 100, rationale: 'A' }),
  row({ rowId: '4', name: 'alpha Flexi Cap', clientText: 'Sample Client A', action: 'Retain', amount: { kind: 'retain' }, sortAmount: null }),
  row({ rowId: '5', name: 'Delta Index', clientText: 'Sample Client A', action: 'New Addition', amount: { kind: 'add', basis: 'pct', amount: '', pct: '5.00' }, sortAmount: null }),
];
const ids = (rs: readonly RowVM[]) => rs.map((r) => r.rowId).join('');

describe('the sort of the plan table', () => {
  test('a heading cycles up, down, the plan\'s order; another heading starts up; aria-sort on the sorted one only', () => {
    let s: PlanSort = null;
    s = nextSort(s, 'amount');
    assert.deepEqual(s, { key: 'amount', dir: 1 });
    assert.equal(ariaSortOf(s, 'amount'), 'ascending');
    assert.equal(ariaSortOf(s, 'name'), undefined);
    s = nextSort(s, 'amount');
    assert.deepEqual(s, { key: 'amount', dir: -1 });
    assert.equal(ariaSortOf(s, 'amount'), 'descending');
    assert.equal(nextSort(s, 'amount'), null);
    assert.equal(ariaSortOf(null, 'amount'), undefined);
    assert.deepEqual(nextSort({ key: 'amount', dir: -1 }, 'name'), { key: 'name', dir: 1 });
    // every column of the table has its key; the row number has none
    assert.deepEqual(Object.keys(SORT_KEY_OF), [...COLUMNS]);
  });

  test('numbers as numbers, blanks last both ways', () => {
    assert.equal(ids(sortPlanRows(ROWS, { key: 'amount', dir: 1 })), '23145', '50, 100, 200, then Retain and the New Addition (blank)');
    assert.equal(ids(sortPlanRows(ROWS, { key: 'amount', dir: -1 })), '13245', 'blanks still last');
    assert.equal(ids(sortPlanRows(ROWS, { key: 'pct', dir: 1 })), '53214', '5.00 (a New Addition too: CR-0070), 33.33, 50.00, 100.00, then the blank');
    assert.equal(ids(sortPlanRows(ROWS, { key: 'pct', dir: -1 })), '12354');
    assert.equal(sortValue(ROWS[3]!, 'pct'), null);
    assert.equal(sortValue(ROWS[4]!, 'amount'), null);
  });

  test('text without regard to case, equal rows in the plan\'s order; the client as shown (the select\'s label)', () => {
    assert.equal(ids(sortPlanRows(ROWS, { key: 'name', dir: 1 })), '24315', 'alpha (2) and alpha (4) are equal: plan order');
    assert.equal(ids(sortPlanRows(ROWS, { key: 'name', dir: -1 })), '51324', 'equal rows keep the plan order down too');
    assert.equal(sortValue(ROWS[1]!, 'client'), 'sample client b');
    assert.equal(ids(sortPlanRows(ROWS, { key: 'client', dir: 1 })), '34512');
    assert.equal(ids(sortPlanRows(ROWS, { key: 'category', dir: 1 })), '31245', 'blank categories last');
    assert.equal(ids(sortPlanRows(ROWS, { key: 'rationale', dir: 1 })), '31245');
  });

  test('the action by the order of the boxes (Exit, Retain, Partial Rebalance, New Addition, Top-Up), not the alphabet', () => {
    assert.equal(ids(sortPlanRows(ROWS, { key: 'action', dir: 1 })), '14253');
    assert.equal(ids(sortPlanRows(ROWS, { key: 'action', dir: -1 })), '35241');
  });

  test('the rows given are never changed: the plan, the slides and the workbook keep the plan\'s order', () => {
    const copy = [...ROWS];
    sortPlanRows(ROWS, { key: 'name', dir: -1 });
    planRowsShown(ROWS, { sort: { key: 'amount', dir: 1 }, filter: 'Exit' });
    assert.deepEqual(ROWS, copy);
    assert.equal(ids(sortPlanRows(ROWS, null)), '12345');
  });
});

describe('the filter by an action box', () => {
  test('one action\'s rows; a second click shows all; filtered then sorted', () => {
    let v = toggleFilter(NO_PLAN_VIEW, 'Retain');
    assert.equal(v.filter, 'Retain');
    assert.equal(ids(filterPlanRows(ROWS, v.filter)), '4');
    v = toggleFilter(v, 'Retain');
    assert.equal(v.filter, null);
    assert.equal(ids(planRowsShown(ROWS, { sort: { key: 'amount', dir: -1 }, filter: null })), '13245');
    const two = [...ROWS, row({ rowId: '6', action: 'Exit', amount: { kind: 'exit', text: '9.00', pct: '100.00' }, sortAmount: 900 })];
    assert.equal(ids(planRowsShown(two, { sort: { key: 'amount', dir: -1 }, filter: 'Exit' })), '61');
    assert.equal(ids(filterPlanRows(ROWS, 'Top-Up')), '3');
  });

  test('goes off when a row moves to another action or a fund is added to another box; stays for the same action; the sort stays', () => {
    const v = { sort: { key: 'name', dir: 1 } as PlanSort, filter: 'Exit' as const };
    assert.deepEqual(afterAction(v, 'Retain'), { sort: v.sort, filter: null });
    assert.equal(afterAction(v, 'Exit'), v);
    assert.equal(afterAction(NO_PLAN_VIEW, 'Exit'), NO_PLAN_VIEW);
    assert.equal(afterAction(v, 'New Addition').filter, null);
  });

  test('the chip and the empty table say it in words, without a long dash', () => {
    assert.equal(filterChipText('Partial Rebalance'), 'Filtered to Partial Rebalance, clear');
    assert.equal(filterEmptyText('Top-Up'), 'No instruments assigned to Top-Up.');
    assert.doesNotMatch(filterChipText('Exit') + filterEmptyText('Exit'), /[–—]/);
  });
});
