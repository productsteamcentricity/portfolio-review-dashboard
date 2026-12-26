// C-22 performance-sheet (deck-design-system.md §4, §2.3, §5 "Performance: centre all but Instrument Name", §7; parity
// rows E-71, E-127, DA-24, BR-7.3; Q-45; KI-034, KI-073; AC-11): per bucket of section 5's performance view-model
// (views/performance.ts), in its order, its groups in its order (the engine places ELSS, Dividend Yield, Contra and Value
// inside Diversified, Global and FoF last, hybrid and debt by risk, Q-45) and its columns (no 2Y on Debt MF only), the
// fund rows with their markers and the benchmark rows in the §2.3 style (honey fill, italic, brown text). Every column is
// centred except the names. CR-0039 (the owner's brief of 26 Dec 2026, rows 46 to 49): the title names the tables of the slide
// ("Performance Sheet: Equity MF (1/2)"); a short table shares a slide with the table before it when both fit at the full row
// height, so no slide is nearly blank; a bucket with no row takes no slide of its own. The percent signs are in the footnote, not
// in every cell. The footnote opens with each table's plan (Regular or Direct) and the date of its own data (KI-034). Every figure is the view-model's text;
// nothing here computes a value. The last slides' footnote counts the holdings that are in no table (C-23 names the proposed funds), and a benchmark series not in the data is the view-model's note, never an all-dash row.
// The Direct Equity bucket is drawn as the view-model gives it (W-187, D214: in the family deck, as the live deck prints it);
// its figures are the screen's: the 1Y, 3Y and 5Y CAGR of D-023 point 4 is not in the view-model. A31 wires the deck.

import type { CellDisplay } from '../../../views/format.ts';
import type { PerformanceBucketVM, PerformanceRowVM, PerformanceVM } from '../../../views/performance.ts';
import { DIRECT_HOLDING_MARKER } from '../../../views/performance.ts';
import { plural } from '../../../views/format.ts';
import { RB } from '../../../views/rebalancing-after.ts';
import type { Tenor } from '../../../engine/returns/performance.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, type Logo, type SizeDeclaration } from '../chrome.ts';
import { addFittedTable, clientFootnote, deckText, figureText, fittedCell, headText, NA_NOTE, pageHeights } from '../client-table.ts';
import { DECK_EMPTY } from '../deck-format.ts';
import { CONTENT_AREA, FIT, fitTable, fitText, type FitTable, type FitTablePage } from '../fit.ts';
import type { Measure } from '../measure.ts';
import type { TableRowKind } from '../table-style.ts';
import { inchBox, type Box } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { KNOWN_MARKERS, markedRuns, markerNotes, xmlSafeCopy } from './C-21-holdings-sheet.ts';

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
  /** The most tables on a slide. */
  most: 3,
  /** Rows a table's two-line header counts for. */
  headerRows: 1.7,
  /** Left margin of the name cell: group rows at the cell's margin, fund and benchmark rows 14 pt (as a product row, §2.3). */
  indent: { group: 7.2, fund: 14, bench: 14 } as Record<PerformanceRowVM['kind'], number>,
  /** The brief's widths, in inches: the name, a scheme's facts before its returns, any other figure. */
  shares: { name: 2.94, lead: 0.96, figure: 0.75 },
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
const markOf = (r: PerformanceRowVM, marks: ReadonlySet<string>): string => (r.kind === 'fund' && r.marker && marks.has(r.marker) ? r.marker : '');

/** W-177: `title`, C-23's own (the proposed funds' tables drawn as C-22 draws section 5's); absent: C-22's with the tables' names. */
export type C22Options = {
  logo: Logo | null; measure: Measure; previewMarker: string | null; title?: string;
  /** CR-0039: C-23's proposed funds with no table (c23Absent); absent: C-22's holdings with none, counted. */
  proposed?: readonly string[];
};

/** The room a table takes at the full least row height, and whether tables stand together in `pages` slides at it. */
const rowsOf = (b: PerformanceBucketVM): number => b.rows.length + C22_LAYOUT.headerRows;
const roomy = (bs: readonly PerformanceBucketVM[], pages: number): boolean =>
  bs.reduce((a, b) => a + rowsOf(b), 0) * FIT.table.rowMin + (bs.length - 1) * C22_LAYOUT.gap <= CONTENT_AREA.h * pages;

type Group = { tables: PerformanceBucketVM[]; notes: string[] };

/** The tables of each run of slides: a table joins the one before it when both fit, with full rows, on the slides that one takes. */
export function c22Groups(buckets: readonly PerformanceBucketVM[]): Group[] {
  const groups: Group[] = [];
  for (const b of buckets) {
    const last = groups[groups.length - 1];
    if (b.rows.length === 0) continue; // its holdings are counted by c22NoTable
    const pages = last ? Math.max(1, Math.ceil((last.tables.reduce((a, x) => a + rowsOf(x), 0) * FIT.table.rowMin) / CONTENT_AREA.h)) : 1;
    if (last && last.tables.length < C22_LAYOUT.most && roomy([...last.tables, b], pages)) { last.tables.push(b); last.notes.push(...b.notes); } else { groups.push({ tables: [b], notes: [...b.notes] }); }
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

/** A group's tables over its slides: the first table runs over the slides it needs, the others stand under its last rows. */
function layOut(g: Group, marks: ReadonlySet<string>, measure: Measure): Placed[][] {
  const S = C22_LAYOUT.shares;
  const [first, ...rest] = g.tables as [PerformanceBucketVM, ...PerformanceBucketVM[]];
  const fit = (b: PerformanceBucketVM, box: Box, keep = 0): FitTable<PerformanceRowVM> => {
    const end = b.rows[b.rows.length - 1];
    return fitTable<PerformanceRowVM>({
      box, header: [g.tables.length > 1 ? b.key : C22_NAME_HEADER, ...b.leadHeads.map(headText), ...b.cols, ...b.tailHeads.map(headText)], rows: b.rows, wrap: [0], dense: true, measure,
      shares: [S.name, ...b.leadHeads.map(() => S.lead), ...b.cols.map(() => S.figure), ...b.tailHeads.map(() => S.figure)],
      cells: (r) => ({ texts: [deckText(r.name) + markOf(r, marks), ...rowTexts(r, b)], bold: r.kind === 'group', indent: C22_LAYOUT.indent[r.kind] }),
      // A continuation page repeats its group row above its first fund or benchmark row (review F4).
      kinds: { isTotal: () => false, isGroupHeader: (r) => r.kind === 'group', groupDepth: () => 0 },
      ...(keep > 0 ? { reserve: (rows: readonly PerformanceRowVM[]) => (rows.includes(end as PerformanceRowVM) ? keep : 0) } : {}),
    });
  };
  // The tables under the first take their rows' share of the slides' height, so the rows of a slide are about as high.
  const all = g.tables.reduce((a, b) => a + rowsOf(b), 0);
  const pages = Math.max(1, Math.ceil((all * FIT.table.rowMin) / CONTENT_AREA.h));
  const each = Math.min(FIT.table.rowMax, (CONTENT_AREA.h * pages - rest.length * C22_LAYOUT.gap) / all);
  const roomOf = (b: PerformanceBucketVM): number => rowsOf(b) * each;
  const top = fit(first, CONTENT_AREA, rest.reduce((a, b) => a + roomOf(b) + C22_LAYOUT.gap, 0));
  const slides = top.pages.map((page): Placed[] => [{ b: first, rows: page.rows, table: top, page }]);
  for (const b of rest) {
    const table = fit(b, { ...CONTENT_AREA, h: roomOf(b) });
    table.pages.forEach((page, i) => (i === 0 ? slides[slides.length - 1] as Placed[] : (slides.push([]), slides[slides.length - 1] as Placed[])).push({ b, rows: page.rows, table, page }));
  }
  return slides;
}

/** The names of a slide's tables in its title: "Equity MF and Hybrid MF". */
const names = (bs: readonly PerformanceBucketVM[]): string => bs.map((b) => deckText(b.key)).join(', ').replace(/, ([^,]*)$/, (_all, x: string) => ` and ${x}`);

/** The view-model's sentence on the benchmarks' own date starts so (views/performance.ts). */
const BENCH_DATE = 'Benchmarks as on ';

/** A group's footnote, its sentences and how a slide of the group prints them (a mark's note and "NA" only where the slide has them): the plan and date of each table, the units, the basis of the returns, the marks, then what there is room for. */
function footOf(g: Group, absent: (fits: (s: string) => boolean) => readonly string[], measure: Measure): { of: (placed: readonly Placed[]) => string; marks: Set<string> } {
  const mine = [...new Set(g.tables.flatMap((b) => b.rows.flatMap((r) => (r.kind === 'fund' && r.marker ? [r.marker] : []))))];
  const marked = markerNotes(g.notes, KNOWN_MARKERS.concat(DIRECT_HOLDING_MARKER));
  // Tables of one slide whose benchmarks have different dates: each date says whose it is.
  const dated = (x: string): boolean => x.startsWith(BENCH_DATE);
  const several = new Set(g.tables.flatMap((b) => b.notes.filter(dated))).size > 1;
  const whose = (x: string): string => (several && dated(x) ? `${names(g.tables.filter((b) => b.notes.includes(x)))} b${x.slice(1)}` : x);
  const plain = g.notes.filter((x) => !marked.includes(x)).map(whose);
  const hasNA = (b: PerformanceBucketVM, rows: readonly PerformanceRowVM[]): boolean => rows.some((r) => rowTexts(r, b).includes(DECK_EMPTY.unknown));
  const opening = [...g.tables.map((b) => `${b.title}.`), c22UnitNote(g.tables)];
  const foot = clientFootnote([
    ...opening, ...absent((s) => clientFootnote([...opening, s], measure).kept.length > opening.length), ...plain.slice(0, 1), ...markerNotes(marked, mine), g.tables.some((b) => hasNA(b, b.rows)) ? NA_NOTE : '', ...plain.slice(1),
  ], measure);
  const marks = new Set(mine.filter((m) => markerNotes(foot.kept, [m]).length > 0));
  return {
    marks,
    of: (placed) => {
      const here = placed.flatMap(({ rows }) => rows.map((r) => markOf(r, marks))).filter((m) => m !== '');
      const others = markerNotes(foot.kept, [...marks]).filter((x) => !markerNotes([x], here).length);
      return foot.kept.filter((x) => !others.includes(x) && (x !== NA_NOTE || placed.some(({ b, rows }) => hasNA(b, rows)))).join(' ');
    },
  };
}

export function renderC22(pptx: PptxPresentation, source: PerformanceVM, opts: C22Options): C22Result {
  const vm = xmlSafeCopy({ buckets: source.buckets, notes: source.notes, noTable: source.noTable ?? [], proposed: opts.proposed ?? null });
  const { measure } = opts;
  const figures: C22Figure[] = [];
  let slideNo = 0;
  const titled = (bs: readonly PerformanceBucketVM[]): string => opts.title ?? `${C22_TITLE}: ${names(bs)}`;
  // C-23 names those funds in one sentence of its own (c23Absent)
  const own = (b: PerformanceBucketVM): PerformanceBucketVM => (vm.proposed ? { ...b, notes: b.notes.filter((x) => !(b.notShown ?? []).some((y) => y.note === x)) } : b);
  const groups = c22Groups(vm.buckets.map(own));
  for (const g of groups) {
    const last = g === groups[groups.length - 1];
    const foot = footOf(g, (fits) => (!last ? [] : vm.proposed ? c23Absent(vm.proposed, fits) : c22NoTable(vm)), measure);
    const slides = layOut(g, foot.marks, measure);
    slides.forEach((placed, p) => {
      slideNo += 1;
      const slide = chromeSlide(pptx, { title: titled(g.tables), page: p + 1, pages: slides.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.of(placed) });
      let y = CONTENT_AREA.y;
      placed.forEach(({ b, table, page }, i) => {
        const header = [g.tables.length > 1 ? b.key : C22_NAME_HEADER, ...b.leadHeads.map(headText), ...b.cols, ...b.tailHeads.map(headText)];
        const rowH = pageHeights(page);
        addFittedTable(slide, table, { x: CONTENT_AREA.x, y, name: C22_NAMES.table(i) }, [
          header.map((h) => fittedCell(table, 'header', h)),
          ...page.rows.map((r) => {
            const mark = markOf(r, foot.marks);
            const name = fittedCell(table, KIND[r.kind], deckText(r.name), { name: true, left: C22_LAYOUT.indent[r.kind] });
            const cells = rowCells(r, b);
            return [mark ? { ...name, text: markedRuns(deckText(r.name), [mark]) } : name, ...rowTexts(r, b).map((t, c) => fittedCell(table, KIND[r.kind], t, { negative: cells[c]?.negative === true }))];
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
/** The view-model's sentence on the proposed funds with no performance record starts so (c23VM of screen-deck.ts). */
const NO_DATA = `No performance data (${RB.proposedNoData.replace(/^These funds carry/, () => 'they carry')}): `;
/** The proposed funds that have no row: those of the view-model's sentence, without the money, and those a bucket names. */
export function c23NoData(vm: Pick<PerformanceVM, 'buckets' | 'notes'>): string[] {
  const listed = vm.notes.filter((x) => x.startsWith(NO_DATA)).flatMap((x) => x.slice(NO_DATA.length).replace(/\.$/, () => '').split('; '));
  return [...new Set([...listed.map((x) => x.replace(/ [\d,.]+ (Crore|Lakh)(, proposed against .*)?$/, () => '')), ...vm.buckets.flatMap(missingOf)])];
}
/** Their sentence: every name when the footnote holds them, else the first and the number of the others, never nothing. */
function c23Absent(funds: readonly string[], fits: (s: string) => boolean): string[] {
  if (funds.length === 0) return [];
  const say = (k: number): string => (k === 0 ? `No performance data for ${plural(funds.length, 'proposed fund', 'proposed funds')}.`
    : `No performance data for: ${funds.slice(0, k).join('; ')}${k < funds.length ? ` and ${funds.length - k} more` : ''}.`);
  for (let k = funds.length; k > 0; k--) if (fits(say(k))) return [say(k)];
  return [say(0)];
}
export function c23Renderer(vm: PerformanceVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C23_ID) throw new Error(`the C-23 renderer cannot draw ${slide.id}`);
    const r = renderC22(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, title: C23_TITLE, proposed: c23NoData(vm) });
    return { pages: r.pages, charts: r.charts };
  };
}

/** C-22 as a content renderer of the frame builder (frame-build.ts). */
export function c22Renderer(vm: PerformanceVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C22_ID) throw new Error(`the C-22 renderer cannot draw ${slide.id}`);
    const r = renderC22(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
