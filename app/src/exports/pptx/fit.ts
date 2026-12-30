// The fit-to-page helper of the client-ready deck (CR-0035): one place that sizes a table, a block of text and a chart to the
// room a slide gives them. Few rows grow (type and row height), many rows tighten to the least size, and a further slide is made
// only when the rows do not fit at the least size: the existing pagination (paginate.ts paginateTable) is then the fallback, with
// the rows spread evenly over the slides, so no slide carries a few left-over rows. Limits: deck-tokens.json "fit". Sizes in points.
// Nothing here writes to a slide, rounds a figure or changes a text: it measures and returns sizes.

import tokens from '../../config/deck-tokens.json' with { type: 'json' };
import type { Measure } from './measure.ts';
import { paginateTable, type Page, type RowKinds } from './paginate.ts';
import { CHROME } from './chrome.ts';
import type { Box } from './units.ts';

/** The room of a slide's content: x 0.10 to 13.23 in, y 1.00 to 6.88 in. The footnote below it is CHROME.footnote. */
export const CONTENT_AREA: Box = { x: 7.2, y: 72, w: 945.36, h: 423.36 };

// Two of the constants below read another value. They are marked pure so that a bundle that does not use them drops them: the
// current dashboard's insights bundle reaches this file and must not carry it (scripts/build-insights-legacy.mjs --check).
export const FIT = /* @__PURE__ */ ((L = tokens.fit) => ({
  /** Type of a table's body: 10 to 14 pt, a dense table down to 9 pt, in steps of half a point. */
  table: { min: L.tableMin, denseMin: L.tableDenseMin, max: L.tableMax, rowMin: L.rowMin, rowMax: L.rowMax, /** A dense table's least row (0.233 in, as the deck's rows were), only where it saves a page. */ rowTight: L.rowTight },
  /** Type of bullets and prose: 12 to 16 pt. */
  text: { min: L.textMin, max: L.textMax },
  /** Type of a chart's labels. */
  chart: { min: L.chartMin, max: L.chartMax },
  step: 0.5,
  /** Line height in em, above Cambria's own 1.17. */
  leading: 1.2,
  /** Cell margins [top, right, bottom, left]: 0.05 in above and below, 0.10 in left and right. */
  margin: [3.6, 7.2, 3.6, 7.2] as [number, number, number, number],
  /** The same with 3 pt above and below, for a dense table whose rows go down to rowTight. */
  tightMargin: [3, 7.2, 3, 7.2] as [number, number, number, number],
  /** CR-0039: the margins above and below, widest first, of a dense table that must stay on one slide (`onePage`). */
  // CR-0052: never under 1 pt: PptxGenJS reads a cell margin whose first figure is below 1 as inches
  onePagePads: [2.4, 1.8, 1.2, 1],
  /** Lines a header cell takes: its column is widened to the first of these that leaves every text of the rows on one line. */
  headerLines: [2, 3],
  /** Room left at the end of a line, so a text measured as one line is one line in PowerPoint. */
  slack: 0.75,
  /** CR-0065: for a table that keeps room at the end of every line (FitTableSpec.lineSlack), the share of a line's own width left
   * free where that is more than `slack`. Another program may set a long line wider than the font's own widths make it:
   * LibreOffice broke a name of 240 pt that had 0.75 pt (0.31%) to spare, at 11 pt. */
  slackShare: 0.006,
}) as const)();

/** The footnote's box (the slide chrome's), beside the content area. */
export const FOOTNOTE_AREA: Box = /* @__PURE__ */ (() => CHROME.footnote)();

/** The sizes from `max` down to `min` in half points. */
export function sizesDown(max: number, min: number): number[] {
  const out: number[] = [];
  for (let s = max; s >= min - 1e-9; s -= FIT.step) out.push(s);
  return out;
}

/** Stacks parts down a box, `gap` points apart: a number is a fixed height, null an equal share of what is left. */
export function stackArea(box: Box, parts: ReadonlyArray<number | null>, gap: number): Box[] {
  const open = parts.filter((p) => p === null).length;
  const left = box.h - gap * Math.max(0, parts.length - 1) - parts.reduce<number>((a, p) => a + (p ?? 0), 0);
  if (left < -1e-9) throw new RangeError(`the parts are ${(-left).toFixed(1)} pt taller than their box`);
  let y = box.y;
  return parts.map((p) => {
    const h = p ?? left / open;
    const b = { x: box.x, y, w: box.w, h };
    y += h + gap;
    return b;
  });
}

/**
 * CR-0049: sizes blocks of text that stand one under the other (a heading and its text) to one page: the largest type at which they
 * fit with the least gap, then the free room between them, up to the greatest gap. `heights` gives the blocks' heights at a size; at
 * the least size they are taken as they are, for the caller has paged them at it.
 */
export function fitBlocks(box: Box, heights: (size: number) => readonly number[], range: { max: number; min: number }, gap: { min: number; max: number }): { size: number; boxes: Box[] } {
  const taken = (hs: readonly number[]): number => sum(hs) + gap.min * Math.max(0, hs.length - 1);
  const size = sizesDown(range.max, range.min).find((z) => taken(heights(z)) <= box.h + 1e-9) ?? range.min;
  const hs = heights(size);
  const free = Math.max(0, box.h - taken(hs)) / Math.max(1, hs.length - 1);
  return { size, boxes: stackArea({ ...box, h: Math.max(box.h, taken(hs)) }, hs, Math.min(gap.max, gap.min + free)) };
}

// ---------------------------------------------------------------------------------------------------------------
// Tables

/** What a row prints: the text of each column, whether it is bold, and the left margin of its name when that is indented: the first
 * column's, or the column's the table names (FitTableSpec.indented). */
export type FitRow = { texts: readonly string[]; bold?: boolean; indent?: number };

export type FitTableSpec<T> = {
  /** The room of the table on every page. */
  box: Box;
  header: readonly string[];
  rows: readonly T[];
  cells: (row: T) => FitRow;
  /** Columns whose text may wrap (names), first to give up width first. Other columns wrap only when nothing else is left. */
  wrap: readonly number[];
  /** Wanted widths of the columns, in any unit: a column gets its share unless its longest text needs more. */
  shares?: readonly number[];
  /** CR-0043: the least width of a column in points, by its index: a long text in it wraps at that width at the narrowest. */
  least?: Readonly<Record<number, number>>;
  /** CR-0043: the greatest height the body rows grow to, for a table of few rows with long texts; absent: FIT.table.rowMax. */
  rowMax?: number;
  /** CR-0052: the body rows also take the room the header and the total leave at their own greatest height, but for this many points under the table. */
  bodyFills?: number;
  /** A dense table (holdings, performance, overlap) may go down to 9 pt. */
  dense?: boolean;
  /** CR-0039: a dense table the brief wants on ONE slide: when the tight rows still need a second page, the margins above and below
   * the text give way (never the 9 pt type) while that brings the table onto one page. */
  onePage?: boolean;
  /** CR-0052: the left and right cell margins, in points, of a table of many narrow columns; absent: 7.2 (FIT.margin). */
  side?: number;
  /** CR-0039: a column is never narrower than two words joined by a no-break space (a rupee sign and its unit). */
  joined?: boolean;
  /** CR-0065: the column whose left margin a row's `indent` is, where the indented names do not stand in the first (the Rebalancing
   * Holding Sheet: the second); absent: the first. A table drawn with an indent the fit was not told of plans a name on fewer lines
   * than it takes, and grows over what stands under it. */
  indented?: number;
  /** CR-0065: every line of a cell keeps room at its end, in a header cell and in a text of several lines too: FIT.slack, or
   * FIT.slackShare of the line's own width where that is more. Absent: only a text on one line has room, FIT.slack, as in every
   * table before. A line that fills its cell is planned there and drawn one line lower, and the table grows over what stands under
   * it (the Rebalancing Holding Sheet: at 14 pt the head "% Allocation after the plan" was planned on three lines with nothing to
   * spare and drawn on four; at 11 pt LibreOffice drew a name of 240 pt that had 0.75 pt to spare on two lines). */
  lineSlack?: boolean;
  /** CR-0065, section 9 (D522): every line of a HEADER cell keeps that room. Absent: the fit decides for itself (fitTable): a table
   * with a header line that fills its cell is fitted a second time with the room, and that fit stands where it takes no smaller type,
   * no page more, no row more on two lines and no more height (so a table that shares its slide never needs a slide more); where
   * it costs one of these, the table stays as it was. false: never (as every table before). true: always. */
  headSlack?: boolean;
  /** CR-0048: each page's rows fill its own page; else all pages have the row height of the fullest. */
  ownLevel?: boolean;
  kinds: Omit<RowKinds<T>, 'fits'>;
  /**
   * Points a page of these rows keeps free under the table (a notes box), or null when the page cannot be printed with them
   * (its footnote is full). `many`: the table runs over more than one page.
   */
  reserve?: (rows: readonly T[], many: boolean) => number | null;
  measure: Measure;
};

export type FitTablePage<T> = Page<T> & { headerH: number; rowH: number[] };
export type FitTable<T> = {
  /** The type size of the header and the body. */
  size: number;
  widths: number[];
  /** The cell margins the heights were measured with: write the cells with these. */
  margin: [number, number, number, number];
  pages: FitTablePage<T>[];
  /** Body rows that take more than one line. */
  wrapped: number;
  /** False when a page is taller than its box: a single row does not fit under the header. The caller shortens its text. */
  fits: boolean;
};

type Sized = { size: number; margin: [number, number, number, number]; widths: number[]; headerH: number; heights: number[]; wrapped: number; /** Header lines past three: a taller header counts against a size as a wrapped row does. */ tall: number };

const sum = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0);

/** The room left free at the end of a line `width` points wide: the slack, or the line's own share where the table keeps room at the
 * end of every line (FitTableSpec.lineSlack) and that is more. */
const slackOf = <T>(spec: FitTableSpec<T>, width: number): number => (spec.lineSlack ? Math.max(FIT.slack, width * FIT.slackShare) : FIT.slack);
/** The widest line a cell `box` points wide holds: the cell's own, or less the room at its end where the table keeps it on every line. */
const keptRoom = (box: number): number => (box > FIT.slack ? Math.min(box - FIT.slack, box / (1 + FIT.slackShare)) : box);
const lineRoom = <T>(spec: FitTableSpec<T>, box: number): number => (spec.lineSlack ? keptRoom(box) : box);
/** The same for a header cell, which keeps the room in a table that keeps it on every line and in one that keeps it in its header. */
const headRoom = <T>(spec: FitTableSpec<T>, box: number): number => (spec.lineSlack || spec.headSlack === true ? keptRoom(box) : box);

/**
 * The widths of the columns at a type size, or null when a word would have to break. `natural` is what a column needs for its
 * longest text on one line, `floor` for its widest word. The shares are kept where they hold the natural width. `cut`: a word of a
 * wrapping column longer than the room the others leave may break (PowerPoint breaks it between characters).
 */
function columnWidths<T>(spec: FitTableSpec<T>, rows: readonly FitRow[], size: number, cut: boolean): number[] | null {
  const { measure } = spec;
  const left = spec.side ?? FIT.margin[3], right = spec.side ?? FIT.margin[1];
  const word = (t: string, bold: boolean): number => Math.max(0, ...t.split(spec.joined ? /[ \n]+/ : /\s+/).map((w) => measure.width(w, size, bold)));
  // what a text `width` points wide needs of its column: its own width, the margins and the room at its end
  const cell = (width: number, r: FitRow | null, c: number): number => width + ((c === (spec.indented ?? 0) && r?.indent !== undefined ? r.indent : left) + right + slackOf(spec, width));
  const floor = spec.header.map((h, c) => Math.max(spec.least?.[c] ?? 0, cell(word(h, true), null, c), ...rows.map((r) => cell(word(r.texts[c] ?? '', r.bold === true), r, c))));
  if (cut) {
    let over = sum(floor) - spec.box.w;
    for (const c of spec.wrap) {
      if (over <= 0) break;
      const least = cell(word(spec.header[c] as string, true), null, c) + (rows.some((r) => r.indent !== undefined) ? left : 0);
      const give = Math.min(over, Math.max(0, (floor[c] as number) - least));
      floor[c] = (floor[c] as number) - give;
      over -= give;
    }
  }
  // The columns are widened, in steps of 2 points, for a header of two lines, or three, when the width is there.
  const headed = (most: number): number[] => spec.header.map((h, c) => {
    let w = floor[c] as number;
    while (measure.lines(h, size, true, headRoom(spec, w - left - right)) > most) w += 2;
    return w;
  });
  // A text of several lines is as wide as its longest line.
  const wide = (t: string, bold: boolean): number => (t.includes('\n') ? Math.max(...t.split('\n').map((x) => measure.width(x, size, bold))) : measure.width(t, size, bold));
  const text = spec.header.map((_h, c) => Math.max(floor[c] as number, ...rows.map((r) => cell(wide(r.texts[c] ?? '', r.bold === true), r, c))));
  const W = spec.box.w;
  const natural = FIT.headerLines.map((most) => headed(most).map((w, c) => Math.max(w, text[c] as number))).find((ws) => sum(ws) <= W) ?? text;
  if (sum(floor) > W + 1e-9) return null;
  let over = sum(natural) - W;
  if (over > 0) {
    // Not every text fits on one line: the wrapping columns give way first, in order, then the others together.
    const out = [...natural];
    for (const c of spec.wrap) {
      const give = Math.min(over, (out[c] as number) - (floor[c] as number));
      out[c] = (out[c] as number) - give;
      over -= give;
      if (over <= 1e-9) return out;
    }
    const spare = out.map((w, c) => w - (floor[c] as number));
    const total = sum(spare);
    return out.map((w, c) => w - (over * (spare[c] as number)) / total);
  }
  // Every text on one line: the columns whose share is too small take what they need, the rest share what is left.
  const share = spec.shares ?? natural;
  const fixed = new Set<number>();
  for (;;) {
    const rest = W - sum(natural.filter((_w, c) => fixed.has(c)));
    const shares = sum(share.filter((_s, c) => !fixed.has(c)));
    const give = (c: number): number => (rest * (share[c] as number)) / shares;
    const short = natural.map((_w, c) => c).filter((c) => !fixed.has(c) && give(c) < (natural[c] as number) - 1e-9);
    if (short.length === 0) return natural.map((w, c) => (fixed.has(c) ? w : give(c)));
    for (const c of short) fixed.add(c);
  }
}

function sizedAt<T>(spec: FitTableSpec<T>, rows: readonly FitRow[], size: number, tight: boolean, cut: boolean, pad?: number): Sized | null {
  const widths = columnWidths(spec, rows, size, cut);
  if (widths === null) return null;
  const own: [number, number, number, number] = pad !== undefined ? [pad, FIT.margin[1], pad, FIT.margin[3]] : tight ? FIT.tightMargin : FIT.margin;
  const margin: [number, number, number, number] = spec.side === undefined ? own : [own[0], spec.side, own[2], spec.side];
  const [top, right, bottom, left] = margin;
  const least = pad !== undefined ? 0 : tight ? FIT.table.rowTight : FIT.table.rowMin;
  const lines = (r: FitRow): number => r.texts.reduce((most, t, c) => {
    const box = (widths[c] as number) - (c === (spec.indented ?? 0) && r.indent !== undefined ? r.indent : left) - right;
    return Math.max(most, spec.measure.lines(t, size, r.bold === true, lineRoom(spec, box)));
  }, 1);
  const height = (n: number): number => Math.max(least, n * size * FIT.leading + top + bottom);
  const counts = rows.map(lines);
  const head = spec.header.reduce((most, t, c) => Math.max(most, spec.measure.lines(t, size, true, headRoom(spec, (widths[c] as number) - left - right))), 1);
  return { size, margin, widths, headerH: height(head), tall: Math.max(0, head - 3), heights: counts.map(height), wrapped: counts.filter((n) => n > 1).length };
}

/** The pages at a size, with the page `h` points tall. */
function pagesAt<T>(spec: FitTableSpec<T>, s: Sized, h: number): Page<T>[] {
  const heightOf = new Map(spec.rows.map((r, i) => [r, s.heights[i] as number]));
  const reserve = spec.reserve;
  const run = (many: boolean): Page<T>[] => {
    const room = { top: 0, bottom: h };
    return paginateTable(spec.rows, s.heights, room, room, s.headerH, {
      ...spec.kinds,
      ...(reserve ? {
        fits: (rows: readonly T[]) => {
          const keep = reserve(rows, many);
          return keep !== null && s.headerH + sum(rows.map((r) => heightOf.get(r) as number)) + keep <= h + 1e-9;
        },
      } : {}),
    });
  };
  const one = run(false);
  return one.length === 1 ? one : run(true);
}

/** The row height that fills `room` when every row under it is raised to it, at most `max`: a taller row keeps its height. */
export function fillHeight(heights: readonly number[], room: number, max: number): number {
  let spare = room - sum(heights);
  if (heights.length === 0 || spare <= 0) return 0;
  const up = [...heights].sort((a, b) => a - b);
  let level = up[0] as number;
  for (let i = 0; i < up.length && spare > 1e-9 && level < max; i++) {
    const next = Math.min(max, i + 1 < up.length ? (up[i + 1] as number) : max);
    const step = Math.min(spare / (i + 1), Math.max(0, next - level));
    level += step;
    spare -= step * (i + 1);
  }
  return Math.min(level, max);
}

function remembered<T>(rows: readonly T[], reserve: (rows: readonly T[], many: boolean) => number | null): (rows: readonly T[], many: boolean) => number | null {
  const index = new Map(rows.map((r, i) => [r, i]));
  const known = new Map<string, number | null>();
  return (page, many) => {
    const key = `${many}:${page.map((r) => index.get(r)).join()}`;
    const have = known.get(key);
    if (have !== undefined) return have;
    const v = reserve(page, many);
    known.set(key, v);
    return v;
  };
}

/**
 * Sizes a table to its box. Of the sizes that need the fewest pages it takes the one that wraps the fewest rows (and keeps the header to three lines), and of those the
 * largest; then the rows grow, up to the greatest row height, to fill the box. Over several pages the rows are spread evenly
 * and grow by the same height. Throws when the columns that do not wrap are
 * wider than the slide even at 9 pt.
 *
 * CR-0065, section 9 (D522): where a header line of the table so fitted fills its cell, another program may draw that line one
 * line lower, and the whole table with it. Such a table is fitted once more with room at the end of every header line, and
 * that fit stands where the room is free: no smaller type, no page more, no row more on two lines, no more height, and a table
 * that fitted still fits. So the table takes no more of its slide than before, alone or beside another. Where it costs one of
 * these the table stays as it was. A table whose header has the room already is not touched.
 */
export function fitTable<T>(given: FitTableSpec<T>): FitTable<T> {
  const plain = fitTableAs(given);
  if (given.lineSlack || given.headSlack !== undefined || !headFills(given, plain)) return plain;
  const kept = fitTableAs({ ...given, headSlack: true });
  return kept.size >= plain.size && kept.pages.length <= plain.pages.length && kept.wrapped <= plain.wrapped && (kept.fits || !plain.fits) && tallOf(kept) <= tallOf(plain) + 0.005 ? kept : plain;
}
/** The height of a fitted table's tallest page: its header and its rows. */
const tallOf = <T>(t: FitTable<T>): number => Math.max(0, ...t.pages.map((p) => p.headerH + p.rowH.reduce((a, h) => a + h, 0)));

/** A header cell of a fitted table has a line without the room at its end: counted with the room, the header takes a line more. */
function headFills<T>(spec: FitTableSpec<T>, t: FitTable<T>): boolean {
  return spec.header.some((h, c) => {
    const box = (t.widths[c] as number) - t.margin[3] - t.margin[1];
    return spec.measure.lines(h, t.size, true, keptRoom(box)) > spec.measure.lines(h, t.size, true, box);
  });
}

/** The fit itself, for the spec as it is given. */
function fitTableAs<T>(given: FitTableSpec<T>): FitTable<T> {
  const n = given.header.length;
  const cells = given.rows.map(given.cells);
  for (const c of cells) if (c.texts.length !== n) throw new RangeError(`a row has ${c.texts.length} texts for ${n} columns`);
  // The room a page keeps is asked once per set of rows: the sizes below try the same pages again and again.
  const spec: FitTableSpec<T> = given.reserve ? { ...given, reserve: remembered(given.rows, given.reserve) } : given;
  type Tried = Sized & { pages: Page<T>[] };
  const at = (from: number, to: number, tight = false, cut = false, pad?: number): Tried[] => {
    const sized = sizesDown(from, to).map((z) => sizedAt(spec, cells, z, tight, cut, pad)).filter((s): s is Sized => s !== null);
    if (!spec.reserve) return sized.map((s) => ({ ...s, pages: pagesAt(spec, s, spec.box.h) }));
    // The kept room only adds pages: a size that needs more pages without it than another needs with it is out.
    const { reserve: _reserve, ...bare } = spec;
    const least = sized.map((s) => ({ s, pages: pagesAt(bare, s, spec.box.h).length })).sort((a, b) => a.pages - b.pages);
    const out: Tried[] = [];
    for (const { s, pages } of least) if (out.every((o) => pages <= o.pages.length)) out.push({ ...s, pages: pagesAt(spec, s, spec.box.h) });
    return out.sort((a, b) => b.size - a.size);
  };
  let tried = at(FIT.table.max, spec.dense ? FIT.table.denseMin : FIT.table.min);
  // Too many columns for the least size: down to the dense table's, never below it.
  if (tried.length === 0) tried = at(FIT.table.min, FIT.table.denseMin);
  // Still none: a name with a word longer than its column (a 300-character code) breaks inside the word, as it did before.
  if (tried.length === 0) tried = at(FIT.table.denseMin, FIT.table.denseMin, false, true);
  if (tried.length === 0) throw new RangeError(`the table's ${n} columns do not fit ${spec.box.w} points at ${FIT.table.denseMin} pt`);
  let fewest = Math.min(...tried.map((s) => s.pages.length));
  if (spec.dense && fewest > 1) {
    // A page more than one: the tighter rows are taken when they save a page, and only then.
    const tighter = at(FIT.table.min, FIT.table.denseMin, true);
    const least = Math.min(...tighter.map((s) => s.pages.length));
    if (least < fewest) { tried = tighter; fewest = least; }
    for (const pad of spec.onePage && fewest > 1 ? FIT.onePagePads : []) {
      const one = at(FIT.table.denseMin, FIT.table.denseMin, true, false, pad);
      if (one.length > 0 && one[0]!.pages.length === 1) { tried = one; fewest = 1; break; }
    }
  }
  const best = tried.filter((s) => s.pages.length === fewest).reduce((a, s) => (s.wrapped + s.tall < a.wrapped + a.tall ? s : a));
  let pages = best.pages;
  if (fewest > 1) {
    // The least page height that still needs no further page spreads the rows evenly.
    let lo = 0;
    let hi = spec.box.h;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      const p = pagesAt(spec, best, mid);
      if (p.length === fewest) { hi = mid; pages = p; } else lo = mid;
    }
  }
  const heightOf = new Map(spec.rows.map((r, i) => [r, best.heights[i] as number]));
  const own = pages.map((p) => [best.headerH, ...p.rows.map((r) => heightOf.get(r) as number)]);
  const roomOf = (p: (typeof pages)[number]): number => spec.box.h - (spec.reserve?.(p.rows, pages.length > 1) ?? 0), rowMax = spec.rowMax ?? FIT.table.rowMax;
  const levels = pages.map((p, i) => fillHeight(own[i] as number[], roomOf(p), rowMax));
  const even = Math.min(...levels);
  const least = spec.bodyFills === undefined ? even : Math.max(even, Math.min(...pages.map((p, i) => {
    const ends = (own[i] as number[]).map((h, r) => (r === 0 || spec.kinds.isTotal(p.rows[r - 1] as T) ? Math.max(h, FIT.table.rowMax) : 0));
    return fillHeight((own[i] as number[]).filter((_h, r) => ends[r] === 0), roomOf(p) - sum(ends) - spec.bodyFills!, rowMax);
  })));
  const fits = pages.every((p, i) => {
    const keep = spec.reserve ? spec.reserve(p.rows, pages.length > 1) : 0;
    return keep !== null && sum(own[i] as number[]) + keep <= spec.box.h + 1e-6;
  });
  return {
    size: best.size, widths: best.widths, wrapped: best.wrapped, fits, margin: best.margin,
    pages: pages.map((p, i) => {
      const level = spec.ownLevel ? (levels[i] as number) : least;
      const [headerH, ...rowH] = (own[i] as number[]).map((h, r) => Math.max(h, r === 0 || spec.kinds.isTotal(p.rows[r - 1] as T) ? Math.min(level, FIT.table.rowMax) : level)) as [number, ...number[]];
      return { ...p, headerH, rowH };
    }),
  };
}

/**
 * CR-0062: the least height a dense table takes on one page: at the least type (9 pt), with the tight rows (`pad` absent) or with `pad`
 * points above and below a line (one of FIT.onePagePads, the last of them the deck's floor for a table: a row of one line is then
 * 12.8 pt). Null when its columns do not fit at that type. A table given this height or more, with `onePage`, is on one page.
 */
export function leastTableHeight<T>(spec: FitTableSpec<T>, pad?: number): number | null {
  const s = sizedAt(spec, spec.rows.map(spec.cells), FIT.table.denseMin, true, false, pad);
  return s === null ? null : s.headerH + sum(s.heights);
}

// ---------------------------------------------------------------------------------------------------------------
// Text and charts

export type FitText = {
  size: number;
  /** Space after each paragraph but the last. */
  gap: number;
  /** The height the text takes. */
  height: number;
  /** False when the text is taller than its box at the least size: the caller shortens it or uses a second slide. */
  fits: boolean;
};

/** Sizes one text box of paragraphs (bullets): the largest type from 16 down to 12 pt that fits, the rest of the room between them. */
export function fitText(paras: readonly string[], box: Box, measure: Measure, opts: { indent?: number; bold?: boolean } = {}): FitText {
  const w = box.w - (opts.indent ?? 0);
  const at = (size: number): FitText => {
    const text = sum(paras.map((p) => measure.lines(p, size, opts.bold === true, w))) * size * FIT.leading;
    const gaps = Math.max(0, paras.length - 1);
    const least = size * 0.35;
    const free = gaps === 0 ? 0 : (box.h - text) / gaps;
    const gap = gaps === 0 ? 0 : Math.max(least, Math.min(size, free));
    return { size, gap, height: text + gap * gaps, fits: text + least * gaps <= box.h + 1e-9 };
  };
  const tried = sizesDown(FIT.text.max, FIT.text.min).map(at);
  return tried.find((t) => t.fits) ?? (tried[tried.length - 1] as FitText);
}

export type FitChart = {
  box: Box;
  /** The type of the category and data labels. */
  labelSize: number;
  /** False when a category label or a data label does not fit its slot at the least size: the caller shortens the names. */
  fits: boolean;
};

/**
 * Sizes a bar or column chart to its box: the largest label type at which every category label stands level in its own slot (at
 * most three lines under a column, one beside a bar) and no data label is wider than its bar's slot.
 */
export function fitChart(
  spec: { direction: 'column' | 'bar'; categories: readonly string[]; dataLabels: readonly string[]; /** Bars side by side in a slot. */ clustered?: number },
  box: Box, measure: Measure,
): FitChart {
  const n = Math.max(1, spec.categories.length);
  const side = spec.clustered ?? 1;
  const ok = (size: number): boolean => {
    const wide = (t: string): number => measure.width(t, size, false);
    if (spec.direction === 'bar') return (box.h * 0.92) / n / side >= size * FIT.leading && spec.categories.every((c) => wide(c) <= box.w * 0.4);
    const slot = (box.w * 0.96) / n;
    return spec.categories.every((c) => c.split(/\s+/).every((w) => wide(w) <= slot * 0.95) && measure.lines(c, size, false, slot * 0.95) <= 3)
      && spec.dataLabels.every((d) => wide(d) <= slot / side);
  };
  const size = sizesDown(FIT.chart.max, FIT.chart.min).find(ok);
  return { box, labelSize: size ?? FIT.chart.min, fits: size !== undefined };
}
