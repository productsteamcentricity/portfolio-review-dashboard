// C-18 Mutual fund equity overview (CR-0038, to the client-ready deck's slide of that name; parity row E-63; U-30), drawn from
// section 5's view-model (views/mfa-vm.ts `slides.c18`): three figures as one table row, the category table (largest market value
// first, with the total) and, in a black-bordered panel, the market value by category as one native bar chart in the table's own
// unit, each bar with its value. Every text and value is the view-model's.

import type { C18VM } from '../../../views/mfa-vm.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, FONT, type Logo, type SizeDeclaration } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import { inchBox, type Box } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import type { BarLabels, BarRepair, ChartLabels } from '../postprocess.ts';
import { deckSpelling } from '../client-table.ts';
import { DECK_EMPTY, deckUnitName } from '../deck-format.ts';
import { deckFootnote, headerUnit } from '../deck-notes.ts';
import { MISSING_MARKER } from '../../../config/formats.ts';
import { fillHeight, fitChart, fitTable } from '../fit.ts';
import { addChartPanel, addKpiStrip, addNativeChart, KPI_STRIP_LAYOUT, PANEL_TITLE_H } from '../native-objects.ts';
import { tableCell, type TableRowKind } from '../table-style.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C18_ID = 'C-18';
const n = (s: string): string => `${C18_ID} ${s}`;
export const C18_NAMES = { kpis: n('kpi strip'), table: n('table'), panel: n('panel'), chart: n('chart') } as const;

/** Points, measured on the client-ready deck. */
export const C18_LAYOUT = {
  kpis: { x: 13, y: 77.8, w: 432 },
  table: { x: 13, y: 140, w: 432, h: 355 } as Box,
  /** CR-0043: a table of few rows grows to this row height, and the panel beside it ends where the table does, at this height at least (CR-0049: both use the page). */
  rowMax: 74, panelMin: 340,
  /** The columns' measured widths, in inches. */
  shares: [2.58, 1.14, 1.14, 1.14],
  panel: { x: 460.8, y: 75.6, w: 486, h: 419.4 } as Box,
  /** Title, footnote, preview marker, the panel's title. */
  textBoxBudget: 4,
  layering: [{ under: 'C-18 panel', over: ['C-18 chart'], contained: true }],
} as const;
export const C18_SIZES = { dense: false, roles: { 'C-18 panel': 'panelHeading' } } as const satisfies SizeDeclaration;

export type C18Figure = { page: number; cell: string; text: string };
export type C18Result = { pages: number; overflowNotes: string[]; figures: C18Figure[]; footnotes: string[]; charts: Array<ChartLabels | BarLabels | BarRepair> };

/** The view-model's sentences this slide needs: what the table lists and its date. The risk ratios and the rolling returns it also
 * dates are on other slides. */
export function c18Sentences(notes: readonly string[]): string[] {
  return notes.map((s) => s.replace(/^\*/, () => '').replace(/(^|\. )As on (?=\d)/, (_m, a: string) => `${a}Portfolio as on `).replace(/ Risk ratios as on .*$/, () => '')).filter((s) => !/risk ratios?|rolling/i.test(s));
}

/** CR-0042: an amount whose unit the column's header already names ("(\u20b9 Lakh)"). */
const inHeader = (t: string, unit: string): boolean => new RegExp(`^-?\u20b9.* ${unit.endsWith('Crore') ? 'Cr' : 'L'}$`).test(t);

export function renderC18(pptx: PptxPresentation, source: C18VM, opts: { logo: Logo | null; measure: Measure; previewMarker: string | null }): C18Result {
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const L = C18_LAYOUT;
  const unit = deckUnitName(/^Cr/.test(vm.chart.unit) ? 'crore' : 'lakh');
  const plain = (cells: readonly string[]): string[] => cells.map((t) => (t === MISSING_MARKER ? DECK_EMPTY.unknown : deckSpelling(t)));
  type R = { cells: string[]; total: boolean; band: boolean };
  const rows: R[] = [...vm.rows.map((cells, i) => ({ cells: plain(cells), total: false, band: i % 2 === 1 })), { cells: plain(vm.total).map((t) => (inHeader(t, unit) ? t.replace(/\u20b9| (?:L|Cr)$/g, () => '') : t)), total: true, band: false }];
  const header = vm.cols.map((c) => headerUnit(c, unit));
  const fit = fitTable<R>({ box: L.table, header, rows, cells: (r) => ({ texts: r.cells, bold: r.total }), wrap: [0], shares: L.shares, dense: true, measure, kinds: { isTotal: (r) => r.total, isGroupHeader: () => false, totalOnce: true } });
  const foot = deckFootnote(c18Sentences(vm.notes), measure);
  const figures: C18Figure[] = [];
  const charts: C18Result['charts'] = [];
  const pages = fit.pages.length;
  const level = pages > 1 ? 0 : fillHeight([fit.pages[0]!.headerH, ...fit.pages[0]!.rowH], L.table.h, L.rowMax);
  const heights = fit.pages.map((page) => [page.headerH, ...page.rowH].map((h) => Math.max(h, level)));
  const panel: Box = pages > 1 ? L.panel : { ...L.panel, h: Math.min(L.panel.h, Math.max(L.panelMin, L.table.y + heights[0]!.reduce((a, h) => a + h, 0) - L.panel.y)) };
  fit.pages.forEach((page, p) => {
    const slide = chromeSlide(pptx, { title: vm.title, page: p + 1, pages, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    if (p === 0) {
      addKpiStrip(slide, { ...L.kpis, h: KPI_STRIP_LAYOUT.h }, vm.kpis.map((k) => ({ value: k.text === MISSING_MARKER ? DECK_EMPTY.unknown : k.text, label: k.label })), C18_ID, true);
      vm.kpis.forEach((k) => figures.push({ page: 1, cell: `kpi:${k.id}`, text: k.text }));
      addChartPanel(slide, panel, 'outlined', C18_NAMES.panel, `CMV by category (${unit})`);
      if (vm.chart.values.length > 0) {
        const box: Box = { x: panel.x + 8, y: panel.y + PANEL_TITLE_H, w: panel.w - 16, h: panel.h - PANEL_TITLE_H - 6 };
        // The table's own names, whole: the view-model's chart labels are cut for the screen's canvas.
        const categories = vm.chart.values.map((_v, i) => deckSpelling((vm.rows[i] as string[])[0] as string));
        const labels = vm.chart.values.map((v) => v.toFixed(2));
        const { labelSize } = fitChart({ direction: 'bar', categories, dataLabels: labels }, box, measure);
        charts.push(addNativeChart(slide, {
          kind: 'bar', objectName: C18_NAMES.chart, altText: `Bar chart of the market value of the equity mutual funds by category, in ${unit}`, box,
          categories, series: [{ name: `CMV (${unit})`, values: vm.chart.values }], labelFormat: '#,##0.00', labelSize,
        }));
        categories.forEach((c, i) => figures.push({ page: 1, cell: `bar:${i + 1}`, text: `${c}=${labels[i] as string}` }));
      }
    }
    const rowH = heights[p] as number[];
    slide.addTable([
      header.map((t) => tableCell('header', t, { margin: fit.margin })),
      ...page.rows.map((r) => { const kind: TableRowKind = r.total ? 'grandTotal' : r.band ? 'band' : 'body'; return r.cells.map((t, c) => tableCell(kind, t, { name: c === 0, margin: fit.margin })); }),
    ], {
      ...inchBox({ ...L.table, h: rowH.reduce((a, x) => a + x, 0) }), colW: fit.widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72),
      fontFace: FONT, fontSize: fit.size, margin: fit.margin, autoPage: false, objectName: C18_NAMES.table,
    });
    page.rows.forEach((r, i) => r.cells.forEach((text, ci) => figures.push({ page: p + 1, cell: `table:${i + 1}:${ci + 1}`, text })));
  });
  return { pages, overflowNotes: foot.dropped, figures, footnotes: Array.from({ length: pages }, () => foot.text), charts };
}

export function c18Renderer(vm: C18VM | null, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C18_ID) throw new Error(`the C-18 renderer cannot draw ${slide.id}`);
    if (vm === null) throw new Error('C-18 has no equity mutual fund to draw');
    const r = renderC18(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
