// C-18 Mutual fund equity overview (parity row E-63; U-30): the live page's "MUTUAL FUND ANALYSIS - EQUITY PORTFOLIO
// OVERVIEW" slide (08_exporters.js) drawn from section 5's view-model (views/mfa-vm.ts `slides.c18`): three KPI tiles, the
// category table (largest market value first, with the total) and the market value by category as bars. Every text is the
// view-model's. The bars are native shapes with their value as text (editable), not a chart object: the deck's
// post-processor repairs only pies and 100% stacked columns, and a plain PptxGenJS bar chart is refused by PowerPoint
// without it (postprocess.ts, the third c:axId).

import { C18_BARS, type C18VM } from '../../../views/mfa-vm.ts';
import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { SHAPE } from '../pptxgen-types.ts';
import { addChrome, colour, FONT, NO_MARGIN, typeSize, type Logo, type SizeDeclaration } from '../chrome.ts';
import { KPI, chartPanel, kpiTile } from '../blocks.ts';
import { paginateTable } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addOverflow, C21_LAYOUT, fitFootnote, headerCell, measuredRowHeight, tableBorders, xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C18_ID = 'C-18';
const n = (s: string): string => `${C18_ID} ${s}`;
export const C18_NAMES = { table: n('table'), kpi: (id: string): string => n(`kpi ${id}`), panel: n('panel'), bar: (i: number): string => n(`bar ${i + 1}`), barLabel: (i: number): string => n(`bar label ${i + 1}`), barValue: (i: number): string => n(`bar value ${i + 1}`) } as const;

export const C18_LAYOUT = {
  kpis: { x: 13, step: 156, y: 76 },
  table: { x: 13, y: 132, continuedY: 76, bottom: 495, width: 450, colW: [230, 60, 80, 80] },
  panel: { x: 486, y: 76, w: 461, h: 419, top: 26, pad: 10, labelW: 130, valueW: 52, maxBar: 22 },
  /** Title, footnote, preview marker, three KPI values and labels, the panel title, and a label and a value per bar for
   * at most the C18_BARS largest categories (the view-model cuts the chart there and says so). */
  textBoxBudget: 10 + 2 * C18_BARS,
} as const;

/** The sizes built (D9): not dense; the bar labels and values at the chart label token. */
export const C18_SIZES = { dense: false, roles: { 'C-18 bar label N': 'chartLabel', 'C-18 bar value N': 'chartLabel' } } as const satisfies SizeDeclaration;

export type C18Figure = { page: number; cell: string; text: string };
export type C18Result = { pages: number; overflowNotes: string[]; figures: C18Figure[]; footnotes: string[]; charts: [] };

function bodyRow(cells: readonly string[], total: boolean, i: number): PptxTableCell[] {
  const fill = { color: total ? colour('ink') : i % 2 ? colour('cream') : colour('white') };
  return cells.map((t, c): PptxTableCell => ({ text: t, options: { valign: 'middle', border: tableBorders(), bold: total, color: total ? colour('white') : colour('ink'), fill, align: c === 0 ? 'left' : c === 1 ? 'center' : 'right' } }));
}

export function renderC18(pptx: PptxPresentation, source: C18VM, opts: { logo: Logo | null; measure: Measure; previewMarker: string | null }): C18Result {
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const t = C18_LAYOUT.table;
  const widths = [...t.colW];
  const lefts = widths.map(() => C21_LAYOUT.table.margin[3] as number);
  type R = { cells: string[]; total: boolean };
  const rows: R[] = [...vm.rows.map((cells) => ({ cells, total: false })), { cells: vm.total, total: true }];
  const headerH = measuredRowHeight(vm.cols, widths, lefts, true, measure);
  const heights = rows.map((r) => measuredRowHeight(r.cells, widths, lefts, r.total, measure));
  // C-18 is drawn for the family only, so its footnote names the family scope first, as every family slide should
  const foot = fitFootnote(['Family.', ...vm.notes], measure);
  const pages = paginateTable(rows, heights, { top: t.y, bottom: t.bottom }, { top: t.continuedY, bottom: t.bottom }, headerH, { isTotal: (r) => r.total, isGroupHeader: () => false, totalOnce: true });
  const figures: C18Figure[] = [];
  const overflowNotes: string[] = [];
  const footnotes: string[] = [];
  pages.forEach((page, p) => {
    const first = p === 0;
    footnotes.push(foot.text);
    const slide = pptx.addSlide();
    addChrome(slide, { title: vm.title, page: p + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    addOverflow(slide, foot.overflow, overflowNotes);
    if (first) {
      vm.kpis.forEach((k, i) => {
        const labelLines = measure.lines(k.label, typeSize('kpiLabel'), false, KPI.w - 2 * KPI.pad) > 1 ? 2 : 1;
        kpiTile(slide, C18_LAYOUT.kpis.x + i * C18_LAYOUT.kpis.step, C18_LAYOUT.kpis.y, { display: { text: k.text, marker: null, footnoteStatus: null, negative: false }, label: k.label, name: C18_NAMES.kpi(k.id), labelLines });
        figures.push({ page: 1, cell: `kpi:${k.id}`, text: k.text });
      });
      bars(slide, vm, figures);
    }
    const y = first ? t.y : t.continuedY;
    const rowH = [headerH, ...page.rows.map((r) => heights[rows.indexOf(r)] as number)];
    slide.addTable([vm.cols.map(headerCell), ...page.rows.map((r) => bodyRow(r.cells, r.total, rows.indexOf(r)))], {
      ...inchBox({ x: t.x, y, w: t.width, h: rowH.reduce((a, x) => a + x, 0) }),
      colW: widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
      margin: C21_LAYOUT.table.margin, autoPage: false, objectName: C18_NAMES.table,
    });
    page.rows.forEach((r, i) => r.cells.forEach((text, ci) => figures.push({ page: p + 1, cell: `table:${i + 1}:${ci + 1}`, text })));
  });
  return { pages: pages.length, overflowNotes, figures, footnotes, charts: [] };
}

/** The market value by category: one bar per category, longest for the largest, its value written after it. */
function bars(slide: ReturnType<PptxPresentation['addSlide']>, vm: C18VM, figures: C18Figure[]): void {
  const P = C18_LAYOUT.panel;
  chartPanel(slide, { x: P.x, y: P.y, w: P.w, h: P.h }, { title: `CMV by category (${vm.chart.unit})`, name: C18_NAMES.panel });
  const k = vm.chart.values.length;
  if (k === 0) return;
  const top = P.y + P.top;
  const step = (P.h - P.top - P.pad) / k;
  const h = Math.min(P.maxBar, step * 0.7);
  const max = Math.max(...vm.chart.values.map((v) => Math.abs(v)), 0);
  const x0 = P.x + P.pad + P.labelW;
  const span = P.w - 2 * P.pad - P.labelW - P.valueW;
  vm.chart.labels.forEach((label, i) => {
    const v = vm.chart.values[i] as number;
    const y = top + i * step + (step - h) / 2;
    const w = max > 0 ? Math.max(0.5, (Math.abs(v) / max) * span) : 0.5;
    const text = v.toFixed(2);
    slide.addText(label, { ...inchBox({ x: P.x + P.pad, y, w: P.labelW - 6, h }), fontFace: FONT, fontSize: typeSize('chartLabel'), color: colour('textBody'), align: 'right', valign: 'middle', margin: NO_MARGIN, objectName: C18_NAMES.barLabel(i) });
    slide.addShape(SHAPE.rect, { ...inchBox({ x: x0, y, w, h }), fill: { color: colour('gold') }, line: { color: colour('gold'), width: 0 }, objectName: C18_NAMES.bar(i) });
    slide.addText(text, { ...inchBox({ x: x0 + w + 4, y, w: P.valueW - 4, h }), fontFace: FONT, fontSize: typeSize('chartLabel'), color: colour('ink'), align: 'left', valign: 'middle', margin: NO_MARGIN, objectName: C18_NAMES.barValue(i) });
    figures.push({ page: 1, cell: `bar:${i + 1}`, text: `${label}=${text}` });
  });
}

export function c18Renderer(vm: C18VM | null, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C18_ID) throw new Error(`the C-18 renderer cannot draw ${slide.id}`);
    if (vm === null) throw new Error('C-18 has no equity mutual fund to draw');
    const r = renderC18(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
