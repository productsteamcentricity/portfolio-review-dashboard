// C-22 performance-sheet (deck-design-system.md §4, §2.3, §5 "Performance: centre all but Instrument Name", §7; parity
// rows E-71, E-127, DA-24, BR-7.3; Q-45; KI-034, KI-073; AC-11): per bucket of section 5's performance view-model
// (views/performance.ts), in its order, its groups in its order (CR-0043: the deck lists the Value and the ELSS funds under
// their own headings, views/performance.ts deckBuckets; Global and FoF last, hybrid and debt by risk, Q-45) and its columns (2Y on Debt MF where on file), the
// fund rows with their markers and the benchmark rows in the §2.3 style (honey fill, italic, brown text). Every column is
// centred except the names. CR-0039 (the owner's brief of 26 Dec 2026, rows 46 to 49): the title names the tables of the slide
// ("Performance Sheet: Equity MF (1/2)"); a short table shares a slide with the table before it when both fit at the full row
// height, so no slide is nearly blank; a bucket with no row takes no slide of its own. The percent signs are in the footnote, not
// in every cell. CR-0062 (the owner's point of 29 Dec 2026: fewer slides): tables share ONE slide whenever they fit on it at a type and
// a row height not under the deck's floor for a table (9 pt; a point above and below a line), where that saves a slide: the proposed
// funds' tables (C-23) all of them, the sheet's own up to three; only then a further slide. The footnote opens with each table's plan (Regular or Direct) and the date of its own data (KI-034). Every figure is the view-model's text;
// nothing here computes a value. The last slides' footnote counts the holdings that are in no table (C-23 names the proposed funds), and a benchmark series not in the data is the view-model's note, never an all-dash row.
// The Direct Equity bucket is drawn as the view-model gives it (W-187, D214: in the family deck, as the live deck prints it);
// its figures are the screen's: the 1Y, 3Y and 5Y CAGR of D-023 point 4 is not in the view-model. A31 wires the deck.

import type { CellDisplay } from '../../../views/format.ts';
import type { PerformanceBucketVM, PerformanceRowVM, PerformanceVM } from '../../../views/performance.ts';
import { AS_ALL, DIRECT_HOLDING_KIND, DIRECT_ONLY_KIND, directPlanNotes } from '../../../views/performance.ts';
import { markedNotes, notesOf, withMark } from '../../../views/note-mark.ts';
import { plural } from '../../../views/format.ts';
import { RB } from '../../../views/rebalancing-after.ts';
import type { Tenor } from '../../../engine/returns/performance.ts';
import type { HoldingId } from '../../../model/ids.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, type Logo, type SizeDeclaration } from '../chrome.ts';
import { addFittedTable, clientFootnote, deckText, figureText, fittedCell, footnoteFits, headText, NA_NOTE, pageHeights } from '../client-table.ts';
import { DECK_EMPTY } from '../deck-format.ts';
import { CONTENT_AREA, FIT, fitTable, fitText, leastTableHeight, type FitTable, type FitTablePage, type FitTableSpec } from '../fit.ts';
import type { Measure } from '../measure.ts';
import type { TableRowKind } from '../table-style.ts';
import { inchBox, type Box } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C22_ID = 'C-22';
export const C22_TITLE = 'Performance Sheet';
/** The first column's header where a slide holds one table; with more, each table's first header is its name ("Debt MF"). */
export const C22_NAME_HEADER = 'Instrument Name';
/** One sentence for the percentages of a slide's tables: they carry no sign of their own. */
export function c22UnitNote(tables: readonly Pick<PerformanceBucketVM, 'tailHeads'>[]): string {
  const has = (head: string): boolean => tables.some((b) => b.tailHeads.includes(head));
  const parts = ['Returns', ...(has('Large') ? ['market cap split'] : []), ...(has('YTM') ? ['YTM'] : [])];
  return `${parts.join(', ').replace(/, ([^,]*)$/, (_all, last: string) => ` and ${last}`)} in %.`;
}

const n = (s: string): string => `${C22_ID} ${s}`;
export const C22_NAMES = { table: (i: number): string => n(i === 0 ? 'table' : `table ${i + 1}`), notes: n('notes') } as const;

export const C22_LAYOUT = {
  /** Between two tables of a slide. */
  gap: 9,
  /** CR-0049: the rows of a slide of few holdings grow to this height, so that its tables use the page. */
  rowMax: 64,
  /** The most tables on a slide. */
  most: 3,
  /** Rows a table's two-line header counts for. */
  headerRows: 1.7,
  /** Left margin of the name cell: group rows at the cell's margin, fund and benchmark rows 14 pt (as a product row, §2.3). */
  indent: { group: 7.2, fund: 14, bench: 14 } as Record<PerformanceRowVM['kind'], number>,
  /** The brief's widths, in inches: the name, a scheme's facts before its returns, any other figure. */
  shares: { name: 2.94, lead: 0.96, figure: 0.75 },
  /** CR-0062, after its review: the most the smallest type of a slide's tables gives way, in points, so that their first columns line up (`lined`). */
  lineLoss: 1,
  /** Title, footnote, preview marker; a slide with no table has the notes box too. */
  textBoxes: { table: 3, noTable: 4 },
  textBoxBudget: 4,
} as const;

/** The notes box of a slide with no table is body text, not a footnote, although its name ends in "notes" (D9; D110). */
export const C22_SIZES = { dense: false, roles: { [C22_NAMES.notes]: 'body' } } as const satisfies SizeDeclaration;

export type C22Figure = { page: number; bucket: string; row: number; tenor: Tenor; cell: string; text: string };
export type C22Result = { pages: number; overflowNotes: string[]; figures: C22Figure[]; charts: [] };

const KIND = { group: 'category', fund: 'body', bench: 'benchmark' } as const satisfies Record<PerformanceRowVM['kind'], TableRowKind>;

const cellOf = (r: PerformanceRowVM, t: Tenor): CellDisplay | null => (r.kind === 'group' ? null : r.cells[t] ?? null);
/** The scheme's facts of a row (D212), the ones before the returns or after them; nothing on a group or benchmark row. */
const facts = (r: PerformanceRowVM, side: 'lead' | 'tail'): CellDisplay[] => (r.kind === 'fund' ? r[side] : []);
/** A figure without its percent sign (c22UnitNote says it once). */
const bare = (d: CellDisplay | null | undefined): string => figureText(d).replace(/%$/, () => '');

/** The figures of a row, column by column. A group row prints none; a benchmark has none of a scheme's facts. */
function rowCells(r: PerformanceRowVM, b: PerformanceBucketVM): Array<CellDisplay | null> {
  return [...b.leadHeads.map((_h, i) => facts(r, 'lead')[i] ?? null), ...b.cols.map((t) => cellOf(r, t)), ...b.tailHeads.map((_h, i) => facts(r, 'tail')[i] ?? null)];
}
const rowTexts = (r: PerformanceRowVM, b: PerformanceBucketVM): string[] => rowCells(r, b).map((d) => (d ? bare(d) : r.kind === 'group' ? '' : DECK_EMPTY.none));
/** The kind of note of a fund's name, where the slide prints that note; '' for none. */
const markOf = (r: PerformanceRowVM, marks: ReadonlySet<string>): string => (r.kind === 'fund' && r.marker && marks.has(r.marker) ? r.marker : '');

/** W-177: `title`, C-23's own (the proposed funds' tables drawn as C-22 draws section 5's); absent: C-22's with the tables' names. */
export type C22Options = {
  logo: Logo | null; measure: Measure; previewMarker: string | null; title?: string;
  /** CR-0079: those of `proposed` that have returns on file. */
  onFile?: readonly string[];
  /** CR-0039: C-23's proposed funds with no table (c23Absent); absent: C-22's holdings with none, counted. */
  proposed?: readonly string[];
  /** CR-0062, after its review: the most the smallest type of a slide's tables gives way, in points, for the one width of their first
   * columns (`lined`); absent: C22_LAYOUT.lineLoss. Under zero no width is asked, and each table stands as sized on its own. */
  lineLoss?: number;
  /** CR-0043: the holdings the adviser's plan sells whole (soldWhole of C-27). A row is tinted, and the footnote says so, only when
   * every holding it stands for is sold whole: a fund one member sells and another keeps is not. */
  exited?: ReadonlySet<HoldingId>;
};
export const C22_EXIT_NOTE = 'Shaded: sold whole in the plan.';

/** The room a table takes at the full least row height, and whether tables stand together in `pages` slides at it. */
const rowsOf = (b: PerformanceBucketVM): number => b.rows.length + C22_LAYOUT.headerRows;
const roomy = (bs: readonly PerformanceBucketVM[], pages: number): boolean =>
  bs.reduce((a, b) => a + rowsOf(b), 0) * FIT.table.rowMin + (bs.length - 1) * C22_LAYOUT.gap <= CONTENT_AREA.h * pages;

type Group = { tables: PerformanceBucketVM[]; notes: string[] };

/** The slides tables take together at the full least row height. */
const slidesOf = (bs: readonly PerformanceBucketVM[]): number => Math.max(1, Math.ceil((bs.reduce((a, b) => a + rowsOf(b), 0) * FIT.table.rowMin) / CONTENT_AREA.h));

/** The tables of each run of slides: a table joins the one before it when both fit, with full rows, on the slides that one takes. A short
 * table left alone after a run of several slides takes the tables under that run's first one with it, so no slide is half empty (CR-0043). */
export function c22Groups(buckets: readonly PerformanceBucketVM[]): Group[] {
  const groups: Group[] = [];
  for (const b of buckets) {
    const last = groups[groups.length - 1];
    if (b.rows.length === 0) continue; // its holdings are counted by c22NoTable
    const pages = last ? slidesOf(last.tables) : 1;
    if (last && last.tables.length < C22_LAYOUT.most && roomy([...last.tables, b], pages)) { last.tables.push(b); last.notes.push(...b.notes); } else { groups.push({ tables: [b], notes: [...b.notes] }); }
  }
  const group = (tables: PerformanceBucketVM[]): Group => ({ tables, notes: tables.flatMap((b) => b.notes) });
  for (let i = 1; i < groups.length; i += 1) {
    const [first, ...under] = (groups[i - 1] as Group).tables as [PerformanceBucketVM, ...PerformanceBucketVM[]];
    const here = (groups[i] as Group).tables, moved = [...under, ...here];
    const short = here.length === 1 && rowsOf(here[0] as PerformanceBucketVM) * FIT.table.rowMax < CONTENT_AREA.h / 2;
    if (short && under.length > 0 && slidesOf([first]) > 1 && moved.length <= C22_LAYOUT.most && roomy(moved, 1)) { groups[i - 1] = group([first]); groups[i] = group(moved); }
  }
  return groups;
}

/** The names of a bucket's holdings that have no row. */
const missingOf = (b: PerformanceBucketVM): string[] => (b.notShown ?? []).flatMap((x) => x.names);

/** The holdings that are in no table of the sheet, counted: a class without a table, and a bucket none of whose holdings has returns. */
export function c22NoTable(vm: Pick<PerformanceVM, 'buckets' | 'noTable'>): string[] {
  const empty = vm.buckets.filter((b) => b.rows.length === 0 && missingOf(b).length > 0);
  const count = empty.reduce((a, b) => a + missingOf(b).length, 0);
  return [...(vm.noTable ?? []), ...(count > 0 ? [`${plural(count, 'holding', 'holdings')} (${names(empty)}) ${count === 1 ? 'has' : 'have'} no returns in the data.`] : [])];
}

type Placed = { b: PerformanceBucketVM; rows: PerformanceRowVM[]; table: FitTable<PerformanceRowVM>; page: FitTablePage<PerformanceRowVM> };

/** How a table of a group is fitted into a box. `name0`: the width its first column is to have, in points (the tables of a slide in
 * line, `lined`): its least width and its share of the box, the other columns sharing the rest as before. */
function specOf(g: Group, b: PerformanceBucketVM, box: Box, marks: ReadonlySet<string>, measure: Measure, keep = 0, name0?: number): FitTableSpec<PerformanceRowVM> {
  const S = C22_LAYOUT.shares;
  const end = b.rows[b.rows.length - 1];
  const others = [...b.leadHeads.map(() => S.lead), ...b.cols.map(() => S.figure), ...b.tailHeads.map(() => S.figure)], all = others.reduce((a, s) => a + s, 0);
  return {
    ...(name0 === undefined ? {} : { least: { 0: name0 } }),
    joined: true, box, header: [g.tables.length > 1 ? b.key : C22_NAME_HEADER, ...b.leadHeads.map(headText), ...b.cols, ...b.tailHeads.map(headText)], rows: b.rows, wrap: [0], rowMax: C22_LAYOUT.rowMax, dense: true, measure,
    shares: name0 === undefined || all === 0 ? [S.name, ...others] : [name0, ...others.map((s) => (Math.max(0, box.w - name0) * s) / all)],
    cells: (r) => ({ texts: [withMark(deckText(r.name), markOf(r, marks)), ...rowTexts(r, b)], bold: r.kind === 'group', indent: C22_LAYOUT.indent[r.kind] }),
    // A continuation page repeats its group row above its first fund or benchmark row (review F4).
    kinds: { isTotal: () => false, isGroupHeader: (r) => r.kind === 'group', groupDepth: () => 0 },
    ...(keep > 0 ? { reserve: (rows: readonly PerformanceRowVM[]) => (rows.includes(end as PerformanceRowVM) ? keep : 0) } : {}),
  };
}

/** CR-0062: the rows of tables that share a slide, from the tight rows down to the deck's floor for a table. */
const FLOORS: ReadonlyArray<number | undefined> = [undefined, ...FIT.onePagePads];

/**
 * CR-0062: a group's tables on ONE slide, or null when they do not fit on it at the floor (9 pt type, a point above and below a line).
 * Each table has the height it needs at the widest margins that hold them all, and its share of the room that is left.
 */
function layOne(g: Group, marks: ReadonlySet<string>, measure: Measure, name0?: number): Placed[][] | null {
  const room = CONTENT_AREA.h - (g.tables.length - 1) * C22_LAYOUT.gap;
  for (const pad of FLOORS) {
    const needs = g.tables.map((b) => leastTableHeight(specOf(g, b, CONTENT_AREA, marks, measure, 0, name0), pad));
    const all = needs.reduce<number>((a, h) => a + (h ?? Infinity), 0);
    if (all > room + 1e-9) continue;
    const placed = g.tables.map((b, i): Placed => {
      const table = fitTable<PerformanceRowVM>({ ...specOf(g, b, { ...CONTENT_AREA, h: ((needs[i] as number) * room) / all }, marks, measure, 0, name0), onePage: true });
      return { b, rows: (table.pages[0] as FitTablePage<PerformanceRowVM>).rows, table, page: table.pages[0] as FitTablePage<PerformanceRowVM> };
    });
    return placed.every((p) => p.table.pages.length === 1 && p.table.fits) ? [placed] : null;
  }
  return null;
}

/** A group's tables over its slides: the first table runs over the slides it needs, the others stand under its last rows. */
function layOut(g: Group, marks: ReadonlySet<string>, measure: Measure, name0?: number): Placed[][] {
  const [first, ...rest] = g.tables as [PerformanceBucketVM, ...PerformanceBucketVM[]];
  const fit = (b: PerformanceBucketVM, box: Box, keep = 0): FitTable<PerformanceRowVM> => fitTable<PerformanceRowVM>(specOf(g, b, box, marks, measure, keep, name0));
  // The tables under the first take their rows' share of the slides' height, so the rows of a slide are about as high.
  const all = g.tables.reduce((a, b) => a + rowsOf(b), 0);
  const pages = Math.max(1, Math.ceil((all * FIT.table.rowMin) / CONTENT_AREA.h));
  const each = Math.min(C22_LAYOUT.rowMax, (CONTENT_AREA.h * pages - rest.length * C22_LAYOUT.gap) / all);
  const roomOf = (b: PerformanceBucketVM): number => rowsOf(b) * each;
  const top = fit(first, CONTENT_AREA, rest.reduce((a, b) => a + roomOf(b) + C22_LAYOUT.gap, 0));
  const slides = top.pages.map((page): Placed[] => [{ b: first, rows: page.rows, table: top, page }]);
  for (const b of rest) {
    const table = fit(b, { ...CONTENT_AREA, h: roomOf(b) });
    table.pages.forEach((page, i) => (i === 0 ? slides[slides.length - 1] as Placed[] : (slides.push([]), slides[slides.length - 1] as Placed[])).push({ b, rows: page.rows, table, page }));
  }
  return slides;
}

/** The width of the first column of each table of a layout. */
const firstWidths = (slides: readonly Placed[][]): number[] => [...new Set(slides.flat().map((p) => p.table))].map((t) => t.widths[0] as number);

/**
 * CR-0062, after its review: the tables of a group have ONE width for their first column, so that the names of tables that share a
 * slide start and end in line. Each table is sized on its own first (`own`); then all are laid again (`lay`) with one width for
 * the first column, one of their own widths. A table of many columns has no room beside the wide first column of a table of few, and
 * a table of few columns in a large type has names too long for the first column of a table of many: it then comes down in type
 * towards the others. Of the widths that serve all, the one that leaves the smallest type of the tables largest is taken, then the
 * one with the larger types overall, then the wider. No table stands on more slides for it, none has one more name on two lines,
 * and none falls more than `most` points under the smallest type the tables had on their own (never under the floor: the fit holds
 * that). Where no width serves all so, each table keeps its own.
 */
function lined(own: Placed[][], lay: (name0: number) => Placed[][] | null, most: number): Placed[][] {
  const even = (slides: readonly Placed[][]): boolean => { const ws = firstWidths(slides); return Math.max(...ws) - Math.min(...ws) < 0.05; };
  if (most < 0 || firstWidths(own).length < 2 || even(own)) return own;
  const of = (slides: readonly Placed[][]): Map<PerformanceBucketVM, FitTable<PerformanceRowVM>> => new Map(slides.flat().map((p) => [p.b, p.table]));
  const before = of(own);
  const least = Math.min(...[...before.values()].map((t) => t.size)) - most;
  type Tried = { slides: Placed[][]; /** The smallest type of the tables. */ small: number; /** Their types added up. */ sum: number; /** No table is smaller than on its own. */ free: boolean };
  const attempt = (w: number): Tried | null => {
    let next: Placed[][] | null;
    try { next = lay(w); } catch (e) { if (e instanceof RangeError) return null; throw e; } // the other columns have no room beside so wide a first one
    if (next === null || next.length > own.length || next.flat().some((p) => !p.table.fits)) return null;
    const now = [...of(next)];
    if (now.some(([b, t]) => { const was = before.get(b); return was === undefined || t.wrapped > was.wrapped || t.size < least - 1e-9; })) return null;
    const sizes = now.map(([, t]) => t.size);
    return { slides: next, small: Math.min(...sizes), sum: sizes.reduce((a, z) => a + z, 0), free: now.every(([b, t]) => t.size >= (before.get(b)?.size ?? Infinity) - 1e-9) };
  };
  let best: Tried | null = null;
  for (const w of [...new Set(firstWidths(own))].sort((a, b) => b - a)) {
    let next = attempt(w);
    // a name of one table needs more than this width: the width that table takes, when every table can take it
    if (next !== null && !even(next.slides)) next = attempt(Math.max(...firstWidths(next.slides)));
    if (next === null || !even(next.slides)) continue;
    if (best === null || next.small > best.small + 1e-9 || (Math.abs(next.small - best.small) <= 1e-9 && next.sum > best.sum + 1e-9)) best = next;
    if (best.free) break; // no table gives anything: the widest such width
  }
  return best?.slides ?? own;
}

/** The names of a slide's tables in its title: "Equity MF and Hybrid MF". */
const names = (bs: readonly PerformanceBucketVM[]): string => bs.map((b) => deckText(b.key)).join(', ').replace(/, ([^,]*)$/, (_all, x: string) => ` and ${x}`);

/** The plan and date of a slide's tables, a sentence for each; `short`: one for those that share them ("Equity MF and Debt MF, Regular plans, as on 15 Dec 2026."). */
function titleLine(tables: readonly PerformanceBucketVM[]): Line {
  const tail = (b: PerformanceBucketVM): string => (b.title.startsWith(b.key) ? b.title.slice(b.key.length) : b.title);
  const same = [...new Set(tables.map(tail))].map((t) => ({ t, of: tables.filter((b) => tail(b) === t) }));
  return { text: tables.map((b) => `${b.title}.`).join(' '), short: same.map(({ t, of }) => (t === of[0]?.title ? `${t}.` : `${names(of)}${t}.`)).join(' '), rank: 0 };
}

/** The view-model's sentence on the benchmarks' own date starts so (views/performance.ts). */
const BENCH_DATE = 'Benchmarks as on ';

/** One sentence for each kind of mark of a slide's tables, from the rows of them all, and its short form (CR-0077, D531, CR-0086). ", as for every
 * fund of this table" of a held Direct plan's note is not said of a slide on which another table's note leaves it out. */
function markLines(tables: readonly PerformanceBucketVM[], marked: readonly string[], kinds: readonly string[]): Line[] {
  const own = marked.filter((x) => x.startsWith('* A single plan'));
  const of = (kind: string): string[] => tables.filter((b) => kind !== DIRECT_ONLY_KIND || !b.notes.some((x) => own.includes(x)))
    .flatMap((b) => b.rows.flatMap((r) => (r.kind === 'fund' && r.marker === kind && kinds.includes(kind) ? [deckText(r.name)] : [])));
  const bought = marked.find((x) => /^\* (?:In the Direct plan|Direct plans): /.test(x) && !/\((?:only a Direct plan|the only plan of these schemes)\)/.test(x)); // true of a scheme with only a Direct plan too
  const notes = directPlanNotes(of(DIRECT_ONLY_KIND), of(DIRECT_HOLDING_KIND), {
    ...(bought !== undefined ? { bought: /that plan's(, [^;.]*)?[;.]/.exec(bought)?.[1] ?? '' } : {}), all: notesOf(marked, [DIRECT_HOLDING_KIND]).every((x) => x.includes(AS_ALL)) });
  return [...own.map((text): Line => ({ text, rank: 1 })), ...notes.map(({ text, short }): Line => ({ text, middle: text.replace(AS_ALL, () => ''), short, rank: 1 }))];
}

/** A sentence of a footnote. When room is short, `rank` 0 is printed first (what the figures are, the holdings with none, by their `short` count, and the benchmarks' date: they
 * never fall for a mark's note), 1 next (the notes of the marks, by their `short` form, and the basis of the returns), 2 last; the sentences stand in their own order whatever their rank. */
type Line = { text: string; rank: 0 | 1 | 2; short?: string; middle?: string; names?: true };
/** The sentences two footnote lines hold: by rank, then the holdings with no returns by name, then each other short form made whole and the others in order, while they fit. */
function fill(lines: readonly Line[], measure: Measure): string[] {
  let at: string[] = lines.map(() => '');
  const printed = (xs: readonly string[]): string[] => [...new Set(xs.filter((x) => x !== ''))];
  const put = (i: number, text: string): void => {
    const next = at.map((x, k) => (k === i ? deckText(text) : x));
    if (footnoteFits(printed(next).join(' '), measure)) at = next;
  };
  for (const rank of [0, 1]) lines.forEach((l, i) => { if (l.rank === rank) put(i, l.short ?? l.text); });
  for (const named of [true, false]) for (const rank of [1, 2, 0]) lines.forEach((l, i) => { if ((l.names === true) === named && l.rank === rank) { if (l.middle) put(i, l.middle); put(i, l.text); } });
  return printed(at);
}

/**
 * A group's footnote, its sentences and how a slide of the group prints them (a mark's note and "NA" only where the slide has them):
 * the plan and date of each table, the units, the holdings in no table, the basis of the returns, the marks, then what there is room
 * for. `absent` gives the forms of the holdings in no table, the longest first: the longest one that takes no sentence on the figures away
 * is printed, else the last. `today` (CR-0079): another set of forms; no sentence its footnote would print is taken away either.
 */
function footOf(g: Group, absent: ReadonlyArray<readonly string[]>, measure: Measure, isExit: (r: PerformanceRowVM) => boolean, today?: ReadonlyArray<readonly string[]>): { of: (placed: readonly Placed[]) => string; marks: Set<string>; kept: string[] } {
  const mine = [...new Set(g.tables.flatMap((b) => b.rows.flatMap((r) => (r.kind === 'fund' && r.marker ? [r.marker] : []))))];
  const marked = markedNotes(g.notes);
  // Tables of one slide whose benchmarks have different dates: each date says whose it is.
  const dated = (x: string): boolean => x.startsWith(BENCH_DATE);
  const several = new Set(g.tables.flatMap((b) => b.notes.filter(dated))).size > 1;
  const whose = (x: string): string => (several && dated(x) ? `${names(g.tables.filter((b) => b.notes.includes(x)))} b${x.slice(1)}` : x);
  // A table's own holdings with no returns, counted; with several tables on the slide the count says whose they are.
  const counts = new Map(g.tables.flatMap((b) => (b.notShown ?? []).map((x): [string, string] => [x.note, `${plural(x.names.length, 'holding', 'holdings')}${g.tables.length > 1 ? ` (${deckText(b.key)})` : ''} ${x.why}.`])));
  const plain = g.notes.filter((x) => !marked.includes(x)).map((x, i): Line => {
    const short = counts.get(x);
    return short !== undefined ? { text: x, short, rank: 0, names: true } : { text: whose(x), rank: dated(x) ? 0 : i === 0 ? 1 : 2 };
  });
  const hasNA = (b: PerformanceBucketVM, rows: readonly PerformanceRowVM[]): boolean => rows.some((r) => rowTexts(r, b).includes(DECK_EMPTY.unknown));
  const first = (text: string): Line => ({ text, rank: 0 });
  const second = (text: string): Line => ({ text, rank: 1 }), marksOf = markLines(g.tables, marked, mine);
  const linesOf = (list: readonly string[]): Line[] => [
    titleLine(g.tables), first(c22UnitNote(g.tables)), ...list.map(first), ...plain.slice(0, 1), ...marksOf,
    first(g.tables.some((b) => b.rows.some(isExit)) ? C22_EXIT_NOTE : ''), second(g.tables.some((b) => hasNA(b, b.rows)) ? NA_NOTE : ''), ...plain.slice(1),
  ];
  const last = absent[absent.length - 1] ?? [];
  const least = fill(linesOf(last), measure);
  // each sentence on the figures, in one form or the other, that the shortest list leaves room for
  const says = (xs: readonly string[], l: Line): boolean => [l.text, l.middle ?? l.text, l.short ?? l.text].some((x) => xs.includes(deckText(x)));
  const was = today ? footOf(g, today, measure, isExit).kept : [];
  const figures = linesOf([]).filter((l) => (l.rank < 2 && says(least, l)) || says(was, l));
  const kept = absent.slice(0, -1).map((list) => ({ list, kept: fill(linesOf(list), measure) }))
    .find((x) => figures.every((l) => says(x.kept, l)) && x.list.every((s) => x.kept.includes(deckText(s))))?.kept ?? least;
  const marks = new Set(mine.filter((m) => notesOf(kept, [m]).length > 0));
  return {
    marks,
    kept,
    of: (placed) => {
      const here = placed.flatMap(({ rows }) => rows.map((r) => markOf(r, marks))).filter((m) => m !== '');
      const others = notesOf(kept, [...marks]).filter((x) => notesOf([x], here).length === 0);
      return kept.filter((x) => !others.includes(x) && (x !== NA_NOTE || placed.some(({ b, rows }) => hasNA(b, rows))) && (x !== C22_EXIT_NOTE || placed.some(({ rows }) => rows.some(isExit)))).join(' ');
    },
  };
}

export function renderC22(pptx: PptxPresentation, source: PerformanceVM, opts: C22Options): C22Result {
  const vm = xmlSafeCopy({ buckets: source.buckets, notes: source.notes, noTable: source.noTable ?? [], proposed: opts.proposed ?? null, onFile: opts.onFile ?? [] });
  const { measure } = opts;
  const figures: C22Figure[] = [];
  let slideNo = 0;
  const titled = (bs: readonly PerformanceBucketVM[]): string => opts.title ?? `${C22_TITLE}: ${names(bs)}`;
  // C-23 names those funds in one sentence of its own (c23Absent)
  const own = (b: PerformanceBucketVM): PerformanceBucketVM => (vm.proposed ? { ...b, notes: b.notes.filter((x) => !(b.notShown ?? []).some((y) => y.note === x)) } : b);
  const isExit = (r: PerformanceRowVM): boolean => r.kind === 'fund' && (r.holdingIds ?? []).length > 0 && r.holdingIds!.every((id) => opts.exited?.has(id) === true);
  const kindOf = (r: PerformanceRowVM): TableRowKind => (isExit(r) ? 'exit' : KIND[r.kind]);
  const base = c22Groups(vm.buckets.map(own));
  type Laid = { g: Group; foot: ReturnType<typeof footOf>; slides: Placed[][] | null };
  // CR-0079: with funds that have returns on file, the footnote keeps what it would print with them in the one sentence
  const onFile = new Set(vm.onFile);
  const footFor = (g: Group, last: boolean): ReturnType<typeof footOf> => footOf(g, !last ? [] : vm.proposed ? c23Absent(vm.proposed, onFile) : [c22NoTable(vm)], measure, isExit,
    last && vm.proposed && onFile.size > 0 ? c23Absent(vm.proposed) : undefined);
  // CR-0062: a group joins the slide of the one before it when all their tables fit on it at the floor; C-22's title names the
  // tables, so its slide has at most C22_LAYOUT.most of them
  const most = opts.title === undefined ? C22_LAYOUT.most : Infinity;
  const laid: Laid[] = [];
  base.forEach((g, i) => {
    const last = i === base.length - 1, before = laid[laid.length - 1];
    if (before && before.g.tables.length + g.tables.length <= most) {
      const both: Group = { tables: [...before.g.tables, ...g.tables], notes: [...before.g.notes, ...g.notes] };
      const foot = footFor(both, last), slides = layOne(both, foot.marks, measure);
      if (slides) { laid[laid.length - 1] = { g: both, foot, slides }; return; }
    }
    laid.push({ g, foot: footFor(g, last), slides: null });
  });
  const groups = laid.map((x) => x.g);
  const drawn = laid.map(({ g, foot, slides: one }) => {
    // and a group that runs over several slides stands on one when it fits there at the floor
    const usual = one ?? layOut(g, foot.marks, measure);
    const packed = usual.length > 1 ? layOne(g, foot.marks, measure) : null;
    const onOne = packed !== null || one !== null;
    return { g, foot, slides: lined(packed ?? usual, (w) => (onOne ? layOne(g, foot.marks, measure, w) : layOut(g, foot.marks, measure, w)), opts.lineLoss ?? C22_LAYOUT.lineLoss) };
  });
  // C-23 has one title for all its tables, so its slides are counted together: "(1/2)", "(2/2)" (CR-0062, after its review). C-22
  // names the tables of a slide in its title: each run of slides is counted on its own, as before.
  const together = opts.title !== undefined, total = drawn.reduce((a, x) => a + x.slides.length, 0);
  for (const { g, foot, slides } of drawn) {
    slides.forEach((placed, p) => {
      slideNo += 1;
      const slide = chromeSlide(pptx, { title: titled(g.tables), page: together ? slideNo : p + 1, pages: together ? total : slides.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.of(placed) });
      let y = CONTENT_AREA.y;
      placed.forEach(({ b, table, page }, i) => {
        const header = [g.tables.length > 1 ? b.key : C22_NAME_HEADER, ...b.leadHeads.map(headText), ...b.cols, ...b.tailHeads.map(headText)];
        const rowH = pageHeights(page);
        addFittedTable(slide, table, { x: CONTENT_AREA.x, y, name: C22_NAMES.table(i) }, [
          header.map((h) => fittedCell(table, 'header', h)),
          ...page.rows.map((r) => {
            const mark = markOf(r, foot.marks);
            const name = fittedCell(table, kindOf(r), deckText(r.name), { name: true, left: C22_LAYOUT.indent[r.kind] });
            const cells = rowCells(r, b);
            return [mark ? { ...name, text: withMark(deckText(r.name), mark) } : name, ...rowTexts(r, b).map((t, c) => fittedCell(table, kindOf(r), t, { negative: cells[c]?.negative === true }))];
          }),
        ], rowH);
        y += rowH.reduce((a, h) => a + h, 0) + C22_LAYOUT.gap;
        page.rows.forEach((r, ri) => b.cols.forEach((c, ci) => {
          const d = cellOf(r, c);
          if (d) figures.push({ page: slideNo, bucket: b.key, row: b.rows.indexOf(r), tenor: c, cell: `${C22_NAMES.table(i).slice(C22_ID.length + 1)}:${ri + 1}:${b.leadHeads.length + ci + 1}`, text: bare(d) });
        }));
      });
    });
  }
  // Nothing to put in a table: one slide says why, in the notes' own words (D84, D107).
  if (groups.length === 0) {
    slideNo = 1;
    const notes: string[] = [];
    for (const x of [...vm.buckets.flatMap((b) => b.notes), ...vm.notes].map(deckText)) if (!notes.includes(x) && fitText([...notes, x], CONTENT_AREA, measure).fits) notes.push(x);
    const footnote = clientFootnote(vm.buckets.map((b) => `${b.title}.`), measure).text;
    const slide = chromeSlide(pptx, { title: titled(vm.buckets), page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote });
    if (notes.length > 0) {
      const text = fitText(notes, CONTENT_AREA, measure);
      slide.addText(notes.map((s, i) => ({ text: s, options: i < notes.length - 1 ? { breakLine: true } : {} })), {
        ...inchBox({ ...CONTENT_AREA, h: Math.min(CONTENT_AREA.h, text.height) }), fontFace: FONT, fontSize: text.size, color: colour('textBody'), paraSpaceAfter: text.gap,
        align: 'left', valign: 'top', margin: NO_MARGIN, objectName: C22_NAMES.notes,
      });
    }
  }
  return { pages: slideNo, overflowNotes: [], figures, charts: [] };
}

/** W-177: C-23, the proposed funds' performance (live `proposedperf`), drawn as C-22 from the proposed funds' tables. */
export const C23_ID = 'C-23';
export const C23_TITLE = 'Performance: Proposed Funds';
/** The proposed funds' tables, and the names of the proposed funds with no performance record (c23VM of screen-deck.ts). */
export type C23VM = PerformanceVM & { noData: string[]; /** CR-0079: those of noData that have returns on file. */ onFile?: string[] };
/** The proposed funds that have no row: those with no performance record and those a bucket names. */
export function c23NoData(vm: Pick<C23VM, 'buckets' | 'noData'>): string[] {
  return [...new Set([...vm.noData, ...vm.buckets.flatMap(missingOf)])];
}
/** Their sentences, from every name to the first and the number of the others, then their number alone: never nothing.
 * CR-0079: the funds with returns on file (`onFile`) have a sentence of their own; the longer list is cut first. */
function c23Absent(funds: readonly string[], onFile: ReadonlySet<string> = new Set()): string[][] {
  const lists = [false, true].map((on) => ({ on, names: funds.filter((x) => onFile.has(x) === on) })).filter((x) => x.names.length > 0);
  if (lists.length === 0) return [];
  const say = ({ on, names: all }: (typeof lists)[number], k: number): string => {
    const count = plural(all.length, 'proposed fund', 'proposed funds');
    const listed = `${all.slice(0, k).join('; ')}${k < all.length ? ` and ${all.length - k} more` : ''}.`;
    if (on) return `${RB.noTable}: ${k === 0 ? `${count}.` : listed}`;
    return k === 0 ? `No performance data for ${count}.` : `No performance data for: ${listed}`;
  };
  const ks = lists.map((x) => x.names.length);
  const forms = [lists.map((x, i) => say(x, ks[i]!))];
  while (ks.some((k) => k > 0)) {
    const i = ks.lastIndexOf(Math.max(...ks));
    ks[i]! -= 1;
    forms.push(lists.map((x, j) => say(x, ks[j]!)));
  }
  return forms;
}
export function c23Renderer(vm: C23VM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C23_ID) throw new Error(`the C-23 renderer cannot draw ${slide.id}`);
    const r = renderC22(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, title: C23_TITLE, proposed: c23NoData(vm), onFile: vm.onFile ?? [] });
    return { pages: r.pages, charts: r.charts };
  };
}

/** C-22 as a content renderer of the frame builder (frame-build.ts). */
export function c22Renderer(vm: PerformanceVM, measure: Measure, exited?: ReadonlySet<HoldingId>): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C22_ID) throw new Error(`the C-22 renderer cannot draw ${slide.id}`);
    const r = renderC22(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, ...(exited ? { exited } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
}
