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

// ---------------------------------------------------------------------------------------------------------------
// A33 (M4c): blocks of a slide flowing down columns (C-11, C-15, C-16). ADDITIVE: nothing above changes.

/** A labelled table of a slide: its label's height, its header row's height and its rows with their measured heights. */
export type FlowBlock<T> = {
  id: string;
  labelH: number;
  headerH: number;
  rows: readonly T[];
  heights: readonly number[];
  /** The one total row (the last row) is printed once, with the block's last piece (as paginateTable's totalOnce). */
  isTotal?: (row: T) => boolean;
};
/** A column of a page: its left edge, its top and the lowest point any row may reach. */
export type FlowColumn = { x: number; top: number; bottom: number };
/** A piece of a block on one page: its column, its top, its rows (the total with the last piece) and whether it continues. */
export type FlowPiece<T> = { block: string; column: number; y: number; rows: T[]; continued: boolean; last: boolean };

/**
 * Places blocks one under another down the columns of a page, in order: the first page's columns, then each later page's.
 * A block that does not fit the room left in a column continues in the next column (or on the next page) with its label
 * and header again; a piece always holds at least one body row, and the total row closes the block's last piece only. A
 * row taller than a whole column still gets a column of its own. `gap` separates two blocks in one column. Returns the
 * pages, each a list of pieces.
 */
export function flowBlocks<T>(
  blocks: readonly FlowBlock<T>[], first: readonly FlowColumn[], next: readonly FlowColumn[], gap: number,
): FlowPiece<T>[][] {
  if (first.length === 0 || next.length === 0) throw new RangeError('a page needs at least one column');
  const pages: FlowPiece<T>[][] = [[]];
  let page = 0;
  let col = 0;
  const cols = (): readonly FlowColumn[] => (page === 0 ? first : next);
  let y = (cols()[0] as FlowColumn).top;
  const advance = (): void => {
    col += 1;
    if (col >= cols().length) { page += 1; col = 0; pages.push([]); }
    y = (cols()[col] as FlowColumn).top;
  };
  for (const b of blocks) {
    if (b.rows.length !== b.heights.length) throw new RangeError(`${b.id}: ${b.rows.length} rows but ${b.heights.length} heights`);
    const body: Array<{ row: T; h: number }> = [];
    let total: { row: T; h: number } | null = null;
    b.rows.forEach((row, i) => {
      const h = b.heights[i] as number;
      if (!(h >= 0) || !Number.isFinite(h)) throw new RangeError(`${b.id}: row ${i} has no valid height`);
      if (b.isTotal?.(row)) { if (total) throw new RangeError(`${b.id}: more than one total row`); total = { row, h }; } else body.push({ row, h });
    });
    const t = total as { row: T; h: number } | null;
    if (body.length === 0 && t === null) continue;
    let i = 0;
    let continued = false;
    while (i < body.length || (i === 0 && body.length === 0)) {
      const c = cols()[col] as FlowColumn;
      const start = i;
      let used = b.labelH + b.headerH;
      for (; i < body.length; i++) {
        const h = (body[i] as { h: number }).h + (i + 1 === body.length && t ? t.h : 0);
        if (y + used + h > c.bottom + 1e-9) break;
        used += h;
      }
      if (body.length === 0) used += t ? t.h : 0;
      const fresh = y === c.top;
      if (i === start && body.length > 0 && !fresh) { advance(); continue; } // nothing fits here: the next column
      if (i === start && body.length > 0) { used += (body[i] as { h: number }).h + (i + 1 === body.length && t ? t.h : 0); i += 1; } // too tall: alone
      const last = i >= body.length;
      const rows = [...body.slice(start, i).map((x) => x.row), ...(last && t ? [t.row] : [])];
      (pages[page] as FlowPiece<T>[]).push({ block: b.id, column: col, y, rows, continued, last });
      continued = true;
      y += used + gap;
      if (last) break;
      advance();
    }
  }
  if ((pages[pages.length - 1] as FlowPiece<T>[]).length === 0) pages.pop();
  return pages;
}
