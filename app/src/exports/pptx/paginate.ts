// Table pagination by measured row heights (deck-design-system.md §7): the header row and the grand total repeat on
// every page, and a group header (an asset row) never ends a page (KI-122). Heights in points.

import type { AllocationRow } from '../../views/overview-vm.ts';

export type TablePage = { rows: AllocationRow[]; continued: boolean };

/** The vertical room for a table on one page: from its top to the lowest point any row may reach. */
export type TableRoom = { top: number; bottom: number };

type Sized = { row: AllocationRow; h: number };

/**
 * Splits table rows over pages. `rows` and `heights` run in parallel; a row of kind 'total' (the grand total) is
 * taken out of the flow and closes every page. The first page has the room `first`, every later page `next`; each
 * page also holds the header row (`headerHeight`). A row taller than a whole page still gets a page of its own.
 * An asset row is never the last body row of a page that has rows after it: it moves to the next page with its
 * products. Each page's rows end with the grand total when there is one.
 */
export function paginateRows(
  rows: readonly AllocationRow[],
  heights: readonly number[],
  first: TableRoom,
  next: TableRoom,
  headerHeight: number,
): TablePage[] {
  if (rows.length !== heights.length) throw new RangeError(`${rows.length} rows but ${heights.length} heights`);
  const body: Sized[] = [];
  let total: Sized | null = null;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] as AllocationRow;
    const h = heights[r] as number;
    if (!(h >= 0) || !Number.isFinite(h)) throw new RangeError(`row ${r} has no valid height`);
    if (row.kind !== 'total') body.push({ row, h });
    else if (total) throw new RangeError('more than one total row');
    else total = { row, h };
  }
  const totalH = total ? total.h : 0;
  const pages: TablePage[] = [];
  let i = 0;
  do {
    const room = pages.length === 0 ? first : next;
    const capacity = room.bottom - room.top - headerHeight - totalH;
    const start = i;
    let used = 0;
    for (; i < body.length; i++) {
      const h = (body[i] as Sized).h;
      if (i > start && used + h > capacity + 1e-9) break;
      used += h;
    }
    // A group header never ends a page while rows follow it.
    while (i < body.length && i - start > 1 && (body[i - 1] as Sized).row.kind === 'asset') i -= 1;
    const pageRows = body.slice(start, i).map((b) => b.row);
    if (total) pageRows.push(total.row);
    pages.push({ rows: pageRows, continued: pages.length > 0 });
  } while (i < body.length);
  return pages;
}

// ---------------------------------------------------------------------------------------------------------------
// Any table (M3b: C-21 holdings, C-22 performance, C-24 contributors and laggards). paginateRows above stays as it
// is for C-08; this is the same rule over rows of any shape, told apart by two predicates.

export type Page<T> = {
  rows: T[];
  continued: boolean;
  /** How many of the first rows are group rows repeated from an earlier page (0 on a first page). */
  repeated: number;
};

/**
 * How a table's rows are told apart: the one total row that closes every page, and the group headers. With
 * `groupDepth` (0 for the outermost group, 1 for a group inside it, and so on), a continuation page repeats the group
 * headers still open at its first row above it, text unchanged, so no row opens a page without its group.
 */
export type RowKinds<T> = {
  isTotal: (row: T) => boolean;
  isGroupHeader: (row: T) => boolean;
  groupDepth?: (row: T) => number;
  /**
   * Whether a page of these rows (repeated groups, body rows, total) can be printed: for example its footnote's
   * explaining sentences fit (review F5). A row that would make it false starts the next page; a page always takes one
   * body row.
   */
  fits?: (rows: readonly T[]) => boolean;
  /**
   * A31 (W-56b B1): the total row closes the LAST page only (earlier pages end without it), so a reader adding the
   * printed figures down the pages counts it once. Left out: the total closes every page (the default, unchanged).
   */
  totalOnce?: boolean;
};

/**
 * Splits rows of any table over pages by their measured heights, as paginateRows does: the header row on every page,
 * the total row (at most one) taken out of the flow and closing every page, a row taller than a page alone on its
 * page, and no page ending with a group header while rows follow it (KI-122): a run of group headers at the end of a
 * page (an asset row and its product row, say) moves to the next page with the rows under it. With `kinds.groupDepth`,
 * a continuation page opens with the group headers open at its first row (they take room like any row).
 */
export function paginateTable<T>(
  rows: readonly T[],
  heights: readonly number[],
  first: TableRoom,
  next: TableRoom,
  headerHeight: number,
  kinds: RowKinds<T>,
): Page<T>[] {
  if (rows.length !== heights.length) throw new RangeError(`${rows.length} rows but ${heights.length} heights`);
  type Sized = { row: T; h: number };
  const body: Sized[] = [];
  let total: Sized | null = null;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] as T;
    const h = heights[r] as number;
    if (!(h >= 0) || !Number.isFinite(h)) throw new RangeError(`row ${r} has no valid height`);
    if (!kinds.isTotal(row)) body.push({ row, h });
    else if (total) throw new RangeError('more than one total row');
    else total = { row, h };
  }
  // The group headers open before each body row (outermost first), when the table has group depths.
  const depth = kinds.groupDepth;
  const openBefore: Sized[][] = [];
  let open: Array<Sized & { d: number }> = [];
  for (const b of body) {
    openBefore.push(open.slice());
    if (depth && kinds.isGroupHeader(b.row)) {
      const d = depth(b.row);
      open = [...open.filter((o) => o.d < d), { ...b, d }];
    }
  }
  const totalH = total ? total.h : 0;
  const once = kinds.totalOnce === true;
  const pages: Page<T>[] = [];
  let i = 0;
  do {
    const room = pages.length === 0 ? first : next;
    const start = i;
    // A continuation page repeats the groups open at its first row; a group header opening the page needs only those
    // outside it.
    let repeat: Sized[] = [];
    if (depth && pages.length > 0) {
      const head = (body[start] as Sized).row;
      const d = kinds.isGroupHeader(head) ? depth(head) : Infinity;
      repeat = (openBefore[start] as Array<Sized & { d: number }>).filter((o) => o.d < d);
    }
    const capacity = room.bottom - room.top - headerHeight - (once ? 0 : totalH) - repeat.reduce((a, r) => a + r.h, 0);
    let used = 0;
    // With totalOnce the total belongs to a page only when that page takes the last body row.
    const withTotal = (end: number): boolean => total !== null && (!once || end === body.length);
    const candidate = (end: number): T[] => [...repeat.map((r) => r.row), ...body.slice(start, end).map((b) => b.row), ...(withTotal(end) && total ? [total.row] : [])];
    for (; i < body.length; i++) {
      const h = (body[i] as Sized).h;
      const extra = once && i + 1 === body.length ? totalH : 0;
      if (i > start && used + h + extra > capacity + 1e-9) break;
      if (i > start && kinds.fits && !kinds.fits(candidate(i + 1))) break;
      used += h;
    }
    while (i < body.length && i - start > 1 && kinds.isGroupHeader((body[i - 1] as Sized).row)) i -= 1;
    // W-56c H1 (e, f), totalOnce only: a page never holds only group rows; it takes the first row under them.
    if (once && i < body.length && body.slice(start, i).every((b) => kinds.isGroupHeader(b.row))) {
      while (i < body.length && kinds.isGroupHeader((body[i - 1] as Sized).row)) i += 1;
    }
    const pageRows = [...repeat.map((r) => r.row), ...body.slice(start, i).map((b) => b.row)];
    if (total && withTotal(i)) pageRows.push(total.row);
    pages.push({ rows: pageRows, continued: pages.length > 0, repeated: repeat.length });
  } while (i < body.length);
  return pages;
}
