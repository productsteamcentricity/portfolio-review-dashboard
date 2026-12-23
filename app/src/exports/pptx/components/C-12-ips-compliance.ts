// C-12 IPS profile compliance (Portfolio overview; parity row E-51; U-17): the live page's "ips" slide (08_exporters.js)
// drawn from section 2's view-model (views/ips-vm.ts), native and editable: the profile line, then one table of the 28 rows
// (Asset Class, Asset Type, Particulars, IPS Range, Portfolio Actual, Status), each section's first row shaded, the status
// in green when within the band and in red beyond it. Every text is the view-model's; nothing here computes a figure.
// KI-018: when the rows take two slides they are shared evenly, so the second never carries a single row. CR-0024: the Single
// Scheme row's name is shortened at a word to stay on one line (views/ips-vm.ts fitParticulars).
// W-220: a band the analyst changed carries a superscript "a" in its cell, and the footnote sentence that explains it stays on the face.

import type { IpsRowVM, IpsVM } from '../../../views/ips-vm.ts';
import { IPS_COLS, IPS_OWN_MARKER, fitParticulars } from '../../../views/ips-vm.ts';
import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, typeSize, type Logo, type SizeDeclaration } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addOverflow, C21_LAYOUT, fitFootnote, headerCell, markedRuns, markerNotes, measuredRowHeight, tableBorders, xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C12_ID = 'C-12';
const n = (s: string): string => `${C12_ID} ${s}`;
export const C12_NAMES = { table: n('table'), profile: n('profile') } as const;

export const C12_LAYOUT = {
  profile: { x: 13, y: 74, w: 934, h: 22 },
  table: { x: 13, y: 100, bottom: 495, width: 934 },
  /** The live colW (1.6, 1.8, 3.7, 1.5, 1.6, 1.35 in) as shares of the table's width. */
  shares: [1.6, 1.8, 3.7, 1.5, 1.6, 1.35],
  /** Title, footnote, preview marker and the profile line. */
  textBoxBudget: 4,
} as const;

/** The sizes built (D9): not dense; the profile line at the table caption's size, the table at the table token. */
export const C12_SIZES = { dense: false, roles: { 'C-12 profile': 'tableCaption' } } as const satisfies SizeDeclaration;

export type C12Figure = { page: number; row: number; cell: string; text: string };
export type C12Result = { pages: number; overflowNotes: string[]; figures: C12Figure[]; footnotes: string[]; charts: [] };

/** W-220: a band the analyst changed carries the mark IPS_OWN_MARKER, which the footnote explains. */
const ownMarks = (r: IpsRowVM): string[] => (r.own ? [IPS_OWN_MARKER] : []);
export const c12Texts = (r: IpsRowVM): string[] => [r.section, r.sub, r.particulars, `${r.band}${ownMarks(r).join('')}`, r.actual, r.status];

function bodyRow(r: IpsRowVM): PptxTableCell[] {
  const first = r.sectionSpan > 0;
  const fill = first ? { fill: { color: colour('tan') } } : {};
  const o = (bold: boolean, color: string, align: 'left' | 'center') => ({ valign: 'middle' as const, border: tableBorders(), bold, color, align, ...fill });
  const ink = colour('ink');
  const status = r.state === 'within' ? colour('positive') : r.state === 'breach' ? colour('negative') : ink;
  return [
    { text: r.section, options: o(first, ink, 'center') },
    { text: r.sub, options: o(first, ink, 'center') },
    { text: r.particulars, options: o(first, ink, 'left') },
    { text: markedRuns(r.band, ownMarks(r)), options: o(false, ink, 'center') },
    { text: r.actual, options: o(false, ink, 'center') },
    { text: r.status, options: o(r.state !== 'none', status, 'center') },
  ];
}

/** The rows of each page: as many as fit, then shared evenly over the pages that takes (KI-018). */
export function c12Pages(heights: readonly number[], room: number): number[][] {
  const count: number[] = [];
  let used = 0, k = 0;
  heights.forEach((h) => { if (k > 0 && used + h > room) { count.push(k); used = 0; k = 0; } used += h; k++; });
  count.push(k);
  const pages = count.length;
  const per = Math.ceil(heights.length / pages);
  const out: number[][] = [];
  for (let p = 0, i = 0; p < pages; p++) { const rows: number[] = []; for (let j = 0; j < per && i < heights.length; j++) rows.push(i++); out.push(rows); }
  return out;
}

export function renderC12(pptx: PptxPresentation, source: IpsVM, opts: { logo: Logo | null; measure: Measure; previewMarker: string | null }): C12Result {
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const t = C12_LAYOUT.table;
  const sum = C12_LAYOUT.shares.reduce((a, x) => a + x, 0);
  const widths = C12_LAYOUT.shares.map((s) => (t.width * s) / sum);
  const lefts = widths.map(() => C21_LAYOUT.table.margin[3] as number);
  // CR-0024 round 2: the Single Scheme row names its scheme on one line (the name shortened at a word when it does not fit)
  const box = (widths[2] as number) - (lefts[2] as number) - (C21_LAYOUT.table.margin[1] as number);
  vm.rows = vm.rows.map((r) => (r.scheme ? { ...r, particulars: fitParticulars(r.scheme, (x) => measure.lines(x, typeSize('table'), r.sectionSpan > 0, box) === 1) } : r));
  const headerH = measuredRowHeight([...IPS_COLS], widths, lefts, true, measure);
  const heights = vm.rows.map((r) => measuredRowHeight(c12Texts(r), widths, lefts, r.sectionSpan > 0, measure));
  // CR-0027 round 2 (D268 A) and round 3 (R2-2): the sentences on the holdings no row counts stay on the slide; CR-0025: the
  // sentence that explains the mark stays on the slide face whenever a cell carries it (W-243: both kept); CR-0027 round 4: the
  // arbitrage sentence stays too
  const foot = fitFootnote(vm.slide.notes, measure, [...[vm.unsplit, vm.unclassed, vm.arbitrage].filter((x): x is string => x !== null), ...(vm.rows.some((r) => r.own) ? markerNotes(vm.slide.notes, [IPS_OWN_MARKER]) : [])]);
  const pages = c12Pages(heights, t.bottom - t.y - headerH);
  const figures: C12Figure[] = [];
  const overflowNotes: string[] = [];
  const footnotes: string[] = [];
  pages.forEach((rows, p) => {
    footnotes.push(foot.text);
    const slide = chromeSlide(pptx, { title: vm.slide.title, page: p + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    addOverflow(slide, foot.overflow, overflowNotes);
    slide.addText(vm.slide.subtitle, {
      ...inchBox(C12_LAYOUT.profile), fontFace: FONT, fontSize: typeSize('tableCaption'), color: colour('textBody'),
      align: 'left', valign: 'middle', margin: NO_MARGIN, objectName: C12_NAMES.profile,
    });
    const rowH = [headerH, ...rows.map((i) => heights[i] as number)];
    slide.addTable([IPS_COLS.map(headerCell), ...rows.map((i) => bodyRow(vm.rows[i]!))], {
      ...inchBox({ x: t.x, y: t.y, w: t.width, h: rowH.reduce((a, x) => a + x, 0) }),
      colW: widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
      margin: C21_LAYOUT.table.margin, autoPage: false, objectName: C12_NAMES.table,
    });
    rows.forEach((ri, k) => c12Texts(vm.rows[ri]!).forEach((text, ci) => figures.push({ page: p + 1, row: ri, cell: `table:${k + 1}:${ci + 1}`, text })));
  });
  return { pages: pages.length, overflowNotes, figures, footnotes, charts: [] };
}

export function c12Renderer(vm: IpsVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C12_ID) throw new Error(`the C-12 renderer cannot draw ${slide.id}`);
    const r = renderC12(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
