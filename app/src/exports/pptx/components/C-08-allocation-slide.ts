// C-08 asset-allocation (CR-0038, to the client-ready deck's Asset Allocation slide): three figures (invested, market value,
// unrealised gain or loss per OD-18) as one table row, the asset and product table with its Grand Total, the insight in one box
// under it, and on the right two panels: the asset classes and the liquidity, each a native pie whose every slice is labelled.
// Every number is a Figure of the one view-model; nothing here computes or rounds a value. The table is sized by the fit helper;
// rows that do not fit at its least size continue on a further slide, with the header and the Grand Total on every page.

import type { AllocationRow, Figure, Kpi, KpiId, OverviewVM, PieChart } from '../../../views/overview-vm.ts';
import { STATUS } from '../../../model/status.ts';
import { STATUS_PHRASE } from '../../../views/format.ts';
import type { PptxCellMargin, PptxPresentation, PptxSlide, PptxTableCell } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import { xmlSafe, type BarLabels, type BarRepair, type ChartLabels } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';
import { deckMoney, deckUnitName, deckValue } from '../deck-format.ts';
import { deckFootnote, headerUnit, plainFigure, plainInsight, plainNote, staleSentence } from '../deck-notes.ts';
import { fitTable } from '../fit.ts';
import { addChartPanel, addHeading, addInsightLine, addKpiStrip, addNativeChart, HEADING_H, insightLineHeight, KPI_STRIP_LAYOUT, PANEL_TITLE_H } from '../native-objects.ts';
import { SUM_TOLERANCE } from '../stacked-bar.ts';
import { tableCell, type TableRowKind } from '../table-style.ts';

export const C08_ID = 'C-08';
export const C08_TITLE = 'Asset Allocation';
/**
 * W-56c H2: the last line of a footnote whose protected notes do not all fit its two lines; the rest go to the slide notes.
 * Used by the slides of the later batches; C-08 itself carries no notes (CR-0038).
 */
export const DASH_FALLBACK = 'Further reasons for a dash are in the notes under this slide.';

type KpiSlot = Extract<KpiId, 'invested' | 'cmv' | 'gain'>;
type ChartId = PieChart['id'];

const n = (s: string): string => `${C08_ID} ${s}`;

/** Object names on the slide; tests and the overlap rules refer to them. */
export const C08_NAMES = {
  kpis: n('kpi strip'),
  sectionLabel: n('section label'),
  table: n('table'),
  panel: (id: ChartId): string => n(`${id} panel`),
  pie: (id: ChartId): string => n(`${id} pie`),
  pieEmpty: (id: ChartId): string => n(`${id} pie empty`),
} as const;

const KPI_SLOTS: readonly KpiSlot[] = ['invested', 'cmv', 'gain'];
const CHART_IDS: readonly ChartId[] = ['asset', 'liquidity'];

/** Points; measured on the client-ready deck (the panels end at the content area's edge, not at the slide's). */
export const C08_LAYOUT = {
  left: { x: 13, w: 475.2, bottom: 495 },
  kpiY: 76.3,
  heading: { y: 142, text: 'Allocation by Asset Class & Product', continued: 'Allocation by Asset Class & Product (continued)' },
  tableY: 168.5,
  continuedY: 100,
  gap: 10,
  /** The columns' measured widths, the row types' indent. */
  shares: [2.14, 1.73, 1.73, 1.0],
  productIndent: 14,
  panels: { asset: { x: 504, y: 72, w: 443, h: 210 }, liquidity: { x: 504, y: 290, w: 443, h: 205 } } as Record<ChartId, Box>,
  altText: {
    asset: 'Pie chart of asset classes by share of total market value',
    liquidity: 'Pie chart of liquidity categories by share of total market value',
  } as Record<ChartId, string>,
  seriesName: { asset: 'Asset class', liquidity: 'Liquidity' } as Record<ChartId, string>,
  chartLabel: 10,
  /** Text boxes of a slide: title, footnote, preview marker, the heading, the insight, the two panels' titles and an empty chart's note in each. */
  textBoxBudget: { first: 9, continued: 5 },
  /** Objects that may overlap: each `over` object lies inside its `under` object, but the gold rule along the header bar's edge. */
  layering: [
    { under: 'chrome header bar', over: ['chrome title', 'chrome logo'], contained: true },
    { under: 'chrome header bar', over: ['chrome header rule'], contained: false },
    { under: 'chrome footer band', over: ['chrome preview marker'], contained: true },
    ...(['asset', 'liquidity'] as const).map((id) => ({ under: n(`${id} panel`), over: [n(`${id} pie`), n(`${id} pie empty`)], contained: true })),
  ],
  /** Figures printed more than once on one slide, by registry key ('*' stands for one key segment). */
  repeats: [
    { keys: ['totals.invested', 'alloc.total.invested'], reason: 'the KPI and the Grand Total row' },
    { keys: ['totals.cmv', 'alloc.total.cmv'], reason: 'the KPI and the Grand Total row' },
    { keys: ['alloc.asset.*.pct'], reason: 'the asset pie label repeats the table % CMV' },
    { keys: ['alloc.total.*'], reason: 'the Grand Total on every page of the paginated table' },
  ],
} as const;

/** Where a figure is printed: page (1-based) and cell ('kpi:<id>', 'table:<row>:<col>' with the header as row 0, or
 * 'pie:<chart>:<the slice as drawn, the largest first>'). */
export type FigureLocation = { key: string; page: number; cell: string };

/** Where the insight went: drawn on a page, left out for want of room (reported), or none given. */
export type InsightPlacement = { page: number } | 'left-out' | null;
/** `overflowNotes`: sentences the footnote's two lines could not hold; they are not on the slide (the screen carries them). */
export type C08Result = { pages: number; overflowNotes: string[]; figures: FigureLocation[]; charts: Array<ChartLabels | BarLabels | BarRepair>; insight: InsightPlacement };

// ---------------------------------------------------------------------------------------------------------------
// Table and footnote

const TABLE_FIGURES = ['invested', 'cmv', 'pct'] as const;
const ROW_KIND: Readonly<Record<'asset' | 'product' | 'total', TableRowKind>> = { asset: 'assetClass', product: 'body', total: 'grandTotal' };
type Row = AllocationRow & { kind: 'asset' | 'product' | 'total' };

function bodyCells(row: Row, margin: PptxCellMargin): PptxTableCell[] {
  const kind = ROW_KIND[row.kind];
  return [
    tableCell(kind, row.label, { border: 'allocation', margin, name: true, indent: row.kind === 'product' ? C08_LAYOUT.productIndent : 0 }),
    ...TABLE_FIGURES.map((f) => tableCell(kind, plainFigure(row[f]), { border: 'allocation', margin, negative: row[f].display.negative })),
  ];
}

/** The sentence a gain needs beside its figures: the KPI's own words say it already. */
const GAIN_DEFINED = 'gain-def';
/** What the insight's market-cap mix is of: the look-through's equity, not the Equity row of the table. */
export const CAP_MIX_BASIS = 'The market-cap mix is of the equity whose holdings are known.';
/** The footnote of one page: the as-on date, the basis of the market-cap mix where the page prints it, then the notes its figures refer to, in the view-model's order, each sentence once. */
function footnoteOf(vm: OverviewVM, figures: readonly Figure[], measure: Measure, capMix: boolean): { text: string; dropped: string[] } {
  const ids = new Set(figures.flatMap((f) => f.notes));
  const dashed = new Set(figures.filter((f) => plainFigure(f) !== f.display.text).flatMap((f) => f.notes));
  const mine = vm.notes.filter((x) => ids.has(x.id));
  const ordered = [...mine.filter((x) => dashed.has(x.id)), ...mine.filter((x) => !dashed.has(x.id) && x.id !== GAIN_DEFINED), ...mine.filter((x) => x.id === GAIN_DEFINED && !dashed.has(x.id))];
  return deckFootnote([vm.meta.asOnText ? `Portfolio as on ${vm.meta.asOnText}.` : null, capMix ? CAP_MIX_BASIS : null, ...ordered.map((x) => plainNote(x.text)), staleSentence(figures)], measure);
}

// ---------------------------------------------------------------------------------------------------------------
// Charts

/** The text a chart that is not drawn shows: "Chart not drawn: " and its status as the screen's notes word it. */
export function chartNotDrawnText(chart: Pick<PieChart, 'emptyStatus'>): string {
  return `Chart not drawn: ${STATUS_PHRASE[chart.emptyStatus ?? STATUS.NOT_AVAILABLE]}.`;
}

/** The liquidity panel's title names the unit as the asset panel's does. */
function drawChart(slide: PptxSlide, chart: PieChart, figures: FigureLocation[], page: number): ChartLabels | BarLabels | BarRepair | null {
  const panel = C08_LAYOUT.panels[chart.id];
  addChartPanel(slide, panel, 'light', C08_NAMES.panel(chart.id), chart.title);
  const box: Box = { x: panel.x + 6, y: panel.y + PANEL_TITLE_H, w: panel.w - 12, h: panel.h - PANEL_TITLE_H - 4 };
  const shares = chart.slices.flatMap((s) => (s.pct.shown.kind === 'value' ? [{ s, v: s.pct.shown.v }] : []));
  if (chart.emptyStatus !== null || shares.length === 0) {
    slide.addText(chartNotDrawnText(chart), {
      ...inchBox(box), fontFace: FONT, fontSize: typeSize('panelHeading'), color: colour('textBody'), align: 'center',
      valign: 'middle', margin: NO_MARGIN, objectName: C08_NAMES.pieEmpty(chart.id),
    });
    return null;
  }
  // Shares that do not add up to 100 (a class below zero lowers the total) are no parts of a whole: bars, not a pie.
  const whole = Math.abs(shares.reduce((a, x) => a + x.v, 0) - 100) <= SUM_TOLERANCE && shares.every((x) => x.v >= 0);
  // A pie's slices run from the largest (native-objects.ts), and so do their places in `figures`.
  if (whole) shares.sort((p, q) => q.v - p.v);
  shares.forEach((x, k) => figures.push({ key: x.s.pct.key, page, cell: `pie:${chart.id}:${k}` }));
  return addNativeChart(slide, {
    kind: whole ? 'pie' : 'bar', objectName: C08_NAMES.pie(chart.id), altText: C08_LAYOUT.altText[chart.id], box,
    categories: shares.map((x) => x.s.category), series: [{ name: C08_LAYOUT.seriesName[chart.id], values: shares.map((x) => x.v) }], partColours: whole ? shares.map((x) => x.s.colour) : undefined, labelSize: C08_LAYOUT.chartLabel,
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The component

function kpiOf(vm: OverviewVM, id: KpiSlot): Kpi {
  const k = vm.kpis.find((x) => x.id === id);
  if (!k) throw new Error(`the view-model has no ${id} KPI`);
  return k;
}

/** A copy of the view-model whose texts XML can carry (postprocess.ts xmlSafe); registry keys stay as they are. */
export function xmlSafeVM(vm: OverviewVM): OverviewVM {
  const copy = (v: unknown, key: string): unknown => {
    if (typeof v === 'string') return key === 'key' ? v : xmlSafe(v);
    if (Array.isArray(v)) return v.map((x) => copy(x, ''));
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
      for (const [k, x] of Object.entries(v)) out[k] = copy(x, k);
      return out;
    }
    return v;
  };
  return copy(vm, '') as OverviewVM;
}

export function renderC08(
  pptx: PptxPresentation,
  source: OverviewVM,
  opts: {
    logo: Logo | null;
    measure: Measure;
    /**
     * A31 (review follow-up 3, F8): the frame builder's marker (ctx.previewMarker), the one mode of the deck. Left out,
     * the view-model's own marker stands (the overview deck, deck.ts); given (a string or null), it replaces it.
     */
    previewMarker?: string | null;
    /** W-187 (D214 item 3): the insight sentence (views/insights.ts assetInsight), under the table where it ends. */
    insight?: string | null;
  },
): C08Result {
  const vm = xmlSafeVM(source);
  const { measure } = opts;
  const L = C08_LAYOUT;
  const unit = vm.meta.unit;
  const rows = vm.allocation.rows.filter((r): r is Row => r.kind === 'asset' || r.kind === 'product' || r.kind === 'total');
  const marker = opts.previewMarker === undefined ? vm.meta.previewMarker : opts.previewMarker === null ? null : xmlSafe(opts.previewMarker);
  const sentence = opts.insight ? xmlSafe(plainInsight(opts.insight)) : null;
  // A sentence taller than a quarter of the table's room is left out, and the result says so: the table comes first.
  const insight = sentence && insightLineHeight(sentence, L.left.w, measure) <= (L.left.bottom - L.tableY) / 4 ? sentence : null;
  const insightH = insight ? insightLineHeight(insight, L.left.w, measure) : 0;
  const header = vm.allocation.headers.map((h) => headerUnit(h, deckUnitName(unit)));
  const fit = fitTable<Row>({
    box: { x: L.left.x, y: L.tableY, w: L.left.w, h: L.left.bottom - L.tableY - (insight ? insightH + L.gap : 0) },
    header, rows, wrap: [0], shares: L.shares, dense: true, measure,
    cells: (r) => ({ texts: [r.label, ...TABLE_FIGURES.map((f) => plainFigure(r[f]))], bold: r.kind !== 'product', indent: r.kind === 'product' ? L.productIndent + 7.2 : 7.2 }),
    kinds: { isTotal: (r) => r.kind === 'total', isGroupHeader: (r) => r.kind === 'asset' },
  });
  const pages = fit.pages.length;
  const figures: FigureLocation[] = [];
  const overflowNotes: string[] = [];
  const charts: C08Result['charts'] = [];

  fit.pages.forEach((tp, p) => {
    const page = p + 1;
    const first = page === 1;
    // The figures this page prints decide its footnote.
    const pageFigures: Figure[] = [
      ...(first ? KPI_SLOTS.map((id) => kpiOf(vm, id).figure) : []),
      ...tp.rows.flatMap((r) => TABLE_FIGURES.map((field) => r[field])),
      ...(first ? CHART_IDS.flatMap((id) => vm.charts[id].slices.map((s) => s.pct)) : []),
    ];
    const foot = footnoteOf(vm, pageFigures, measure, page === pages && /Within the equity/.test(insight ?? ''));
    for (const s of foot.dropped) if (!overflowNotes.includes(s)) overflowNotes.push(s);
    const slide = chromeSlide(pptx, { title: C08_TITLE, page, pages, logo: opts.logo, previewMarker: marker, footnote: foot.text });
    if (first) {
      addKpiStrip(slide, { x: L.left.x, y: L.kpiY, w: L.left.w, h: KPI_STRIP_LAYOUT.h }, KPI_SLOTS.map((id) => {
        const k = kpiOf(vm, id);
        figures.push({ key: k.figure.key, page, cell: `kpi:${id}` });
        return { value: deckValue(k.figure.value, (v) => deckMoney(v, unit)), label: k.label.replace(/ \((?:Cr\.?|L)\)$/, () => ''), negative: k.figure.display.negative };
      }), C08_ID, true);
    }
    const tableY = first ? L.tableY : L.continuedY;
    addHeading(slide, { x: L.left.x, y: tableY - HEADING_H - 6, w: L.left.w, h: HEADING_H }, first ? L.heading.text : L.heading.continued, C08_NAMES.sectionLabel);
    const rowH = [tp.headerH, ...tp.rowH];
    const h = rowH.reduce((a, b) => a + b, 0);
    slide.addTable([header.map((t) => tableCell('header', t, { border: 'allocation', margin: fit.margin })), ...tp.rows.map((r) => bodyCells(r, fit.margin))], {
      ...inchBox({ x: L.left.x, y: tableY, w: L.left.w, h }), colW: fit.widths.map((w) => w / 72), rowH: rowH.map((x) => x / 72),
      fontFace: FONT, fontSize: fit.size, margin: fit.margin, autoPage: false, objectName: C08_NAMES.table,
    });
    tp.rows.forEach((r, i) => TABLE_FIGURES.forEach((field, c) => figures.push({ key: r[field].key, page, cell: `table:${i + 1}:${c + 1}` })));
    if (insight && page === pages) addInsightLine(slide, { x: L.left.x, y: tableY + h + L.gap, w: L.left.w, h: insightH }, insight, C08_ID);
    if (first) {
      for (const id of CHART_IDS) {
        const spec = drawChart(slide, vm.charts[id], figures, page);
        if (spec) charts.push(spec);
      }
    }
  });

  return { pages, overflowNotes, figures, charts, insight: insight ? { page: pages } : sentence ? 'left-out' : null };
}
