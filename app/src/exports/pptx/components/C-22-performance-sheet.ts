// C-22 performance-sheet (deck-design-system.md §4, §2.3, §5 "Performance: centre all but Instrument Name", §7; parity
// rows E-71, E-127, DA-24, BR-7.3; Q-45; KI-034, KI-073; AC-11): per bucket of section 5's performance view-model
// (views/performance.ts), in its order, its groups in its order (the engine places ELSS, Dividend Yield, Contra and Value
// inside Diversified, Global and FoF last, hybrid and debt by risk, Q-45) and its columns (no 2Y on Debt MF only), the
// fund rows with their markers and the benchmark rows in the §2.3 style (honey fill, italic, brown text). Every column is
// centred except Instrument Name. Each page's section label is the bucket's title, as the screen heads its table, so it
// says which plan's returns it shows ("Equity MF, Direct plans, as on ..."). The footnote opens with the bucket's caption, which names its plan (Regular or Direct)
// and the date of that plan's own data (KI-034), then the bucket's notes in the view-model's order (the returns note,
// missing benchmark series, KI-073) and the status of every dash the page prints. Every figure is the view-model's text;
// nothing here computes a value, and a benchmark series not in the data is the view-model's note, never an all-dash row.
// The Direct Equity bucket is drawn as the view-model gives it; the 1Y, 3Y and 5Y CAGR variant with its price dates
// (D-023 point 4) is not in the view-model yet, so it is not drawn here. Not wired to a screen: A31 wires the deck.

import type { CellDisplay } from '../../../views/format.ts';
import type { PerformanceBucketVM, PerformanceRowVM, PerformanceVM } from '../../../views/performance.ts';
import type { Tenor } from '../../../engine/returns/performance.ts';
import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { addChrome, colour, FONT, typeSize, type Logo } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import { paginateTable } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import {
  addOverflow, C21_LAYOUT, displayText, fitFootnote, headerCell, markedRuns, markerNotes, measuredRowHeight, notesForPage, statusSentences, tableBorders, xmlSafeCopy,
} from './C-21-holdings-sheet.ts';

export const C22_ID = 'C-22';
export const C22_TITLE = 'Performance';
/**
 * The first column's header. Default awaiting the owner: the brief and the design system name the column "Instrument
 * Name" (§2.3, §5); section 5's table heads it "Scheme".
 */
export const C22_NAME_HEADER = 'Instrument Name';

const n = (s: string): string => `${C22_ID} ${s}`;
export const C22_NAMES = { sectionLabel: n('section label'), table: n('table') } as const;

export const C22_LAYOUT = {
  sectionLabel: { x: 13, y: 76, textW: 900 },
  table: {
    x: 13, y: 101.5, bottom: 495, width: 934,
    /** Width of each return column in points; Instrument Name takes the rest. Default awaiting the owner. */
    tenorW: 60,
    /** Left margin of the name cell: group rows 5 pt, fund and benchmark rows 14 pt (as a product row, §2.3). */
    indent: { group: 5, fund: 14, bench: 14 } as Record<PerformanceRowVM['kind'], number>,
  },
  /** Text boxes per slide (§8 item 7): title, footnote, preview marker, section label. */
  textBoxBudget: 4,
} as const;

export type C22Figure = { page: number; bucket: string; row: number; tenor: Tenor; cell: string; text: string };
export type C22Result = { pages: number; overflowNotes: string[]; figures: C22Figure[]; charts: [] };

type Style = { fill: string; text: string; bold: boolean; italic: boolean };

function rowStyle(kind: PerformanceRowVM['kind']): Style {
  // §2.3: a category row tan bold; a benchmark row honey, italic, brown.
  if (kind === 'group') return { fill: colour('tan'), text: colour('ink'), bold: true, italic: false };
  if (kind === 'bench') return { fill: colour('honey'), text: colour('brown'), bold: false, italic: true };
  return { fill: colour('white'), text: colour('ink'), bold: false, italic: false };
}

function cellOf(r: PerformanceRowVM, t: Tenor): CellDisplay | null {
  return r.kind === 'group' ? null : r.cells[t] ?? null;
}

function nameText(r: PerformanceRowVM): string {
  return r.kind === 'fund' && r.marker ? r.name + r.marker : r.name;
}

function bodyRow(r: PerformanceRowVM, cols: readonly Tenor[]): PptxTableCell[] {
  const s = rowStyle(r.kind);
  const m = C21_LAYOUT.table.margin;
  const base = { bold: s.bold, italic: s.italic, color: s.text, fill: { color: s.fill }, valign: 'middle' as const, border: tableBorders() };
  const name: PptxTableCell = {
    text: markedRuns(r.name, r.kind === 'fund' && r.marker ? [r.marker] : []),
    options: { ...base, align: 'left', margin: [m[0] as number, m[1] as number, m[2] as number, C22_LAYOUT.table.indent[r.kind]] },
  };
  const figures = cols.map((t): PptxTableCell => {
    const d = cellOf(r, t);
    if (d === null) return { text: '', options: { ...base, align: 'center' } };
    return { text: markedRuns(d.text, d.marker ? [d.marker] : []), options: { ...base, color: d.negative ? colour('negative') : s.text, align: 'center' } };
  });
  return [name, ...figures];
}

export type C22Options = { logo: Logo | null; measure: Measure; previewMarker: string | null };

/** The figures a page's rows print. */
function pageCells(b: PerformanceBucketVM, rows: readonly PerformanceRowVM[]): CellDisplay[] {
  return rows.flatMap((r) => b.cols.map((c) => cellOf(r, c)).filter((d): d is CellDisplay => d !== null));
}

/**
 * A page's footnote: the bucket's caption (its plan and its own data's date, KI-034), its notes, the dashes' statuses;
 * the section's notes (holdings in no table) on the component's last page. The status sentences explain figures of the
 * page, so they never go to the slide notes (F5).
 */
function footOf(b: PerformanceBucketVM, rows: readonly PerformanceRowVM[], sectionNotes: readonly string[], measure: Measure) {
  const cells = pageCells(b, rows);
  const status = statusSentences(cells);
  // A31: the notes that explain a marker the page prints (a fund's dagger, a cell's "a" or "p") stay on the slide too.
  const markers = [...rows.map((r) => (r.kind === 'fund' ? r.marker ?? '' : '')), ...cells.map((c) => c.marker ?? '')];
  const notes = notesForPage(b.notes, markers); // W-56b F3: a marker note only on a page with its marker
  return fitFootnote([`${b.title}.`, ...notes, ...status, ...sectionNotes], measure, [...markerNotes(notes, markers), ...status]);
}

/** The pages of one bucket's table. */
function bucketPages(b: PerformanceBucketVM, widths: readonly number[], headerH: number, measure: Measure, sectionNotes: readonly string[]) {
  const t = C22_LAYOUT.table;
  const lefts = (r: PerformanceRowVM | null): number[] => widths.map((_w, i) => (i === 0 && r ? t.indent[r.kind] : C21_LAYOUT.table.margin[3] as number));
  const heights = b.rows.map((r) => measuredRowHeight(
    [nameText(r), ...b.cols.map((c) => { const d = cellOf(r, c); return d ? displayText(d) : ''; })], widths, lefts(r), rowStyle(r.kind).bold, measure,
  ));
  const room = { top: t.y, bottom: t.bottom };
  const pages = paginateTable(b.rows, heights, room, room, headerH, {
    // A continuation page repeats its group row above its first fund or benchmark row (review F4).
    isTotal: () => false, isGroupHeader: (r) => r.kind === 'group', groupDepth: () => 0,
    // the section's notes counted on every page: they move to the notes first, so they never make a page shorter
    fits: (rows) => footOf(b, rows, sectionNotes, measure).fits,
  });
  return { pages, heightOf: new Map(b.rows.map((r, i) => [r, heights[i] as number])) };
}

export function renderC22(pptx: PptxPresentation, source: PerformanceVM, opts: C22Options): C22Result {
  const vm = xmlSafeCopy({ buckets: source.buckets, notes: source.notes });
  const { measure } = opts;
  const t = C22_LAYOUT.table;
  const figures: C22Figure[] = [];
  const overflowNotes: string[] = [];
  let slideNo = 0;
  const lastBucket = vm.buckets.length - 1;
  vm.buckets.forEach((b, bi) => {
    const widths = [t.width - t.tenorW * b.cols.length, ...b.cols.map(() => t.tenorW)];
    const header = [C22_NAME_HEADER, ...b.cols];
    const headerH = measuredRowHeight(header, widths, widths.map(() => C21_LAYOUT.table.margin[3] as number), true, measure);
    const { pages, heightOf } = bucketPages(b, widths, headerH, measure, vm.notes);
    pages.forEach((page, p) => {
      slideNo += 1;
      const last = bi === lastBucket && p === pages.length - 1;
      const foot = footOf(b, page.rows, last ? vm.notes : [], measure);
      const slide = pptx.addSlide();
      addChrome(slide, { title: C22_TITLE, page: p + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
      addOverflow(slide, foot.overflow, overflowNotes);
      sectionLabel(slide, C22_LAYOUT.sectionLabel.x, C22_LAYOUT.sectionLabel.y, C22_LAYOUT.sectionLabel.textW, {
        // The bucket's title, as the screen heads its table: it names the plan (Regular or Direct plans) and its date.
        text: page.continued ? `${b.title} (continued)` : b.title, name: C22_NAMES.sectionLabel,
      });
      // D84 (b), the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it): a bucket with
      // no row draws no table (no header-only table); its title and footnote carry it.
      if (page.rows.length > 0) {
        const rows: PptxTableCell[][] = [header.map(headerCell), ...page.rows.map((r) => bodyRow(r, b.cols))];
        const rowH = [headerH, ...page.rows.map((r) => heightOf.get(r) as number)];
        slide.addTable(rows, {
          ...inchBox({ x: t.x, y: t.y, w: t.width, h: rowH.reduce((a, x) => a + x, 0) }),
          colW: widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
          margin: C21_LAYOUT.table.margin, autoPage: false, objectName: C22_NAMES.table,
        });
      }
      page.rows.forEach((r, i) => {
        b.cols.forEach((c, ci) => {
          const d = cellOf(r, c);
          if (d) figures.push({ page: slideNo, bucket: b.key, row: b.rows.indexOf(r), tenor: c, cell: `table:${i + 1}:${ci + 1}`, text: displayText(d) });
        });
      });
    });
  });
  return { pages: slideNo, overflowNotes, figures, charts: [] };
}

/** C-22 as a content renderer of the frame builder (frame-build.ts). */
export function c22Renderer(vm: PerformanceVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C22_ID) throw new Error(`the C-22 renderer cannot draw ${slide.id}`);
    const r = renderC22(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
