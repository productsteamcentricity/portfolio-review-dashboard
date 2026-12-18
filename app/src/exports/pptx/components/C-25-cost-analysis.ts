// C-25 Portfolio cost analysis (Annexure; parity row E-60; U-27): the live page's "Portfolio Cost PPT slide" (08_exporters.js)
// drawn from section 9's view-model (views/cost-vm.ts `slide`), native and editable: the three KPI tiles on the first page,
// the table of the priced schemes by group with each group's subtotal, and the grand total once, on the last page. Every
// text is the view-model's; nothing here computes a figure. The plan, the distributor and the analyst's ratios are the ones
// set in section 9.

import type { CostSlideRow, CostVM } from '../../../views/cost-vm.ts';
import { COST_SLIDE_COLS } from '../../../views/cost-vm.ts';
import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { addChrome, colour, FONT, typeSize, type Logo, type SizeDeclaration } from '../chrome.ts';
import { KPI, kpiTile } from '../blocks.ts';
import { paginateTable } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { plainText } from '../../../views/format.ts';
import { addOverflow, C21_LAYOUT, fitFootnote, headerCell, measuredRowHeight, tableBorders, xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C25_ID = 'C-25';
const n = (s: string): string => `${C25_ID} ${s}`;
export const C25_NAMES = { table: n('table'), kpi: (id: string): string => n(`kpi ${id}`) } as const;

export const C25_LAYOUT = {
  kpis: { x: 13, step: 156, y: 76 },
  table: { x: 13, y: 132, continuedY: 76, bottom: 495, width: 934, numW: 112 },
  /** Title, footnote, preview marker, three KPI values and three KPI labels. */
  textBoxBudget: 9,
} as const;

/** The sizes built (D9): not dense; the tiles at the KPI tokens, the table at the table token. */
export const C25_SIZES = { dense: false, roles: {} } as const satisfies SizeDeclaration;

export type C25Figure = { page: number; row: number; cell: string; text: string };
export type C25Result = { pages: number; overflowNotes: string[]; figures: C25Figure[]; footnotes: string[]; charts: [] };

const textsOf = (r: CostSlideRow): string[] => (r.kind === 'group' ? [r.label, '', '', '', ''] : [...r.cells]);

function bodyRow(r: CostSlideRow): PptxTableCell[] {
  const base = { valign: 'middle' as const, border: tableBorders() };
  if (r.kind === 'group') {
    const o = { ...base, bold: true, color: colour('ink'), fill: { color: colour('tan') } };
    return [{ text: r.label, options: { ...o, align: 'left' } }, ...[1, 2, 3, 4].map((): PptxTableCell => ({ text: '', options: o }))];
  }
  const total = r.kind === 'total';
  const fill = { color: total ? colour('ink') : r.kind === 'subtotal' ? colour('cream') : colour('white') };
  const o = { ...base, bold: r.kind !== 'scheme', color: total ? colour('white') : colour('ink'), fill };
  return r.cells.map((t, i): PptxTableCell => ({ text: i === 0 ? plainText(t) : t, options: { ...o, align: i === 0 ? 'left' : 'center' } }));
}

export function renderC25(pptx: PptxPresentation, source: CostVM, opts: { logo: Logo | null; measure: Measure; previewMarker: string | null }): C25Result {
  const vm = xmlSafeCopy(source).slide;
  const { measure } = opts;
  const t = C25_LAYOUT.table;
  const widths = [t.width - 4 * t.numW, t.numW, t.numW, t.numW, t.numW];
  const lefts = widths.map(() => C21_LAYOUT.table.margin[3] as number);
  const headerH = measuredRowHeight([...COST_SLIDE_COLS], widths, lefts, true, measure);
  const heights = vm.rows.map((r) => measuredRowHeight(textsOf(r), widths, lefts, r.kind !== 'scheme', measure));
  const foot = fitFootnote(vm.notes, measure);
  const pages = paginateTable(vm.rows, heights, { top: t.y, bottom: t.bottom }, { top: t.continuedY, bottom: t.bottom }, headerH, {
    isTotal: (r) => r.kind === 'total', isGroupHeader: (r) => r.kind === 'group', groupDepth: () => 0, totalOnce: true,
  });
  const figures: C25Figure[] = [];
  const overflowNotes: string[] = [];
  const footnotes: string[] = [];
  const kpiLabelW = KPI.w - 2 * KPI.pad;
  pages.forEach((page, p) => {
    const first = p === 0;
    footnotes.push(foot.text);
    const slide = pptx.addSlide();
    addChrome(slide, { title: vm.title, page: p + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    addOverflow(slide, foot.overflow, overflowNotes);
    if (first) {
      vm.kpis.forEach((k, i) => {
        const labelLines = measure.lines(k.label, typeSize('kpiLabel'), false, kpiLabelW) > 1 ? 2 : 1;
        kpiTile(slide, C25_LAYOUT.kpis.x + i * C25_LAYOUT.kpis.step, C25_LAYOUT.kpis.y, { display: { text: k.text, marker: null, footnoteStatus: null, negative: false }, label: k.label, name: C25_NAMES.kpi(k.id), labelLines });
        figures.push({ page: 1, row: -1, cell: `kpi:${k.id}`, text: k.text });
      });
    }
    const y = first ? t.y : t.continuedY;
    const rowH = [headerH, ...page.rows.map((r) => heights[vm.rows.indexOf(r)] as number)];
    slide.addTable([COST_SLIDE_COLS.map(headerCell), ...page.rows.map(bodyRow)], {
      ...inchBox({ x: t.x, y, w: t.width, h: rowH.reduce((a, x) => a + x, 0) }),
      colW: widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
      margin: C21_LAYOUT.table.margin, autoPage: false, objectName: C25_NAMES.table,
    });
    page.rows.forEach((r, i) => textsOf(r).forEach((text, ci) => figures.push({ page: p + 1, row: vm.rows.indexOf(r), cell: `table:${i + 1}:${ci + 1}`, text })));
  });
  return { pages: pages.length, overflowNotes, figures, footnotes, charts: [] };
}

export function c25Renderer(vm: CostVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C25_ID) throw new Error(`the C-25 renderer cannot draw ${slide.id}`);
    const r = renderC25(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
